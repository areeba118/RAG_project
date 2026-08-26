"""
Server-side speech-to-text for the microphone dictation button.

Uses faster-whisper (a CTranslate2 reimplementation of OpenAI's Whisper)
so transcription runs entirely on this server — no external STT API key
needed, consistent with the rest of the stack (local Ollama, local
Chroma). The model is loaded lazily on first use and cached in memory,
same pattern as api.py's get_vectorstore() singleton.

Setup:
    pip install faster-whisper

faster-whisper needs ffmpeg to decode whatever format the browser
recorded in (webm/ogg/etc). Two ways to get that, in the order this
file tries them:

  1. A system ffmpeg already on PATH (apt install ffmpeg / brew install
     ffmpeg / winget install ffmpeg). Nothing extra to configure if
     this is already true.
  2. `pip install imageio-ffmpeg` — bundles its own static ffmpeg
     binary, so there's no PATH/installer step at all. This is the
     recommended path on Windows, where PATH edits from an installer
     often don't take effect until the whole IDE (not just its
     terminal) is restarted. If imageio-ffmpeg is installed, this
     module points faster-whisper's ffmpeg lookup at its bundled
     binary automatically — you don't need to do anything else.

Model size is a speed/accuracy/memory tradeoff. Configure via .env:
    WHISPER_MODEL_SIZE=base       # tiny | base | small | medium | large-v3
    WHISPER_COMPUTE_TYPE=int8     # int8 = fastest/lowest-memory on CPU;
                                   # use "float16" if running on GPU
"""
import os
import shutil
import tempfile

_model = None
_load_error = None


def _ensure_ffmpeg_on_path() -> None:
    """If a system ffmpeg isn't already reachable, fall back to the
    static binary bundled by the optional imageio-ffmpeg package —
    avoids the whole "installer edited PATH but nothing picks it up
    until you restart your IDE" class of problem, especially common on
    Windows. No-ops (does nothing, raises nothing) if neither is
    available; _get_model()'s own try/except below is what surfaces
    that as a clean error to the caller.
    """
    if shutil.which("ffmpeg"):
        return  # system ffmpeg already resolvable — nothing to do
    try:
        import imageio_ffmpeg
        bundled_path = imageio_ffmpeg.get_ffmpeg_exe()
        bundled_dir = os.path.dirname(bundled_path)
        # Prepend so this takes priority over any broken/partial system
        # install, and so faster-whisper's internal ffmpeg subprocess
        # calls (which just invoke "ffmpeg" and rely on PATH) find it.
        os.environ["PATH"] = bundled_dir + os.pathsep + os.environ.get("PATH", "")
    except Exception:
        pass  # imageio-ffmpeg not installed either — leave it to fail loudly below


def _get_model():
    """Loads the Whisper model once and reuses it across requests.

    If loading fails (package not installed, bad model name, etc.), the
    error is cached too — so a broken install doesn't retry a slow,
    doomed model load on every single /transcribe call.
    """
    global _model, _load_error
    if _model is not None or _load_error is not None:
        return _model
    try:
        _ensure_ffmpeg_on_path()
        from faster_whisper import WhisperModel
        model_size = os.getenv("WHISPER_MODEL_SIZE", "base")
        compute_type = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
        device = os.getenv("WHISPER_DEVICE", "cpu")
        _model = WhisperModel(model_size, device=device, compute_type=compute_type)
    except Exception as e:
        _load_error = str(e)
    return _model


def transcribe_audio(file_bytes: bytes, filename_hint: str = "audio.webm") -> str:
    """Transcribes raw audio bytes and returns the recognized text.

    Writes to a temp file because faster-whisper's transcribe() takes a
    file path, not raw bytes.

    Uses delete=False + a manual os.remove() in `finally`, NOT the more
    common `with tempfile.NamedTemporaryFile(delete=True) as tmp:`
    pattern — on Windows, delete=True keeps the file exclusively locked
    by this process's own handle for as long as it's open, so when
    faster-whisper hands the path to its ffmpeg subprocess to read, the
    OS refuses with PermissionError ([Errno 13]) even though we're the
    ones who own the file. Explicitly closing our handle before ffmpeg
    touches it avoids that; Unix doesn't have this locking behavior, so
    it never showed up there.

    Raises RuntimeError if the model isn't available (missing package,
    missing ffmpeg, etc.) so the caller can turn that into a clean 503
    instead of a raw 500 with a traceback.
    """
    model = _get_model()
    if model is None:
        raise RuntimeError(
            f"Speech-to-text model isn't available: {_load_error or 'unknown error'}. "
            "Is faster-whisper installed and ffmpeg on PATH?"
        )

    suffix = os.path.splitext(filename_hint)[1] or ".webm"
    tmp = tempfile.NamedTemporaryFile(suffix=suffix, delete=False)
    tmp_path = tmp.name
    try:
        tmp.write(file_bytes)
        tmp.close()  # release our lock BEFORE ffmpeg opens the same path (see docstring)
        segments, _info = model.transcribe(tmp_path, beam_size=5)
        text = " ".join(seg.text.strip() for seg in segments).strip()
    finally:
        try:
            os.remove(tmp_path)
        except OSError:
            pass  # best-effort cleanup — a leftover temp file isn't worth failing the request over

    return text