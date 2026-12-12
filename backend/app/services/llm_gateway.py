import asyncio
import base64
import hashlib
import io
import json
import re
import time
from typing import Any, AsyncIterator, Dict, List, Optional, Tuple
import httpx
from PIL import Image, ImageOps
from cryptography.fernet import Fernet
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.models.automation import SystemAIConfig

RETIRED_GROQ_MODELS = {
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "llama-3.1-70b-versatile",
    "mixtral-8x7b-32768",
    "gemma2-9b-it",
    "meta-llama/llama-4-scout-17b-16e-instruct",
}

PROVIDER_PRESETS: Dict[str, Dict[str, Any]] = {
    "groq": {
        "label": "Groq Cloud (Free Trial / Fast OpenAI-Compatible)",
        "default_model": "openai/gpt-oss-120b",
        "vision_model": "qwen/qwen3.8-27b",
        "models": ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"],
        "requires_key": True,
        "default_base_url": "https://api.groq.com/openai/v1",
    },
    "gemini": {
        "label": "Google Gemini (AI Studio)",
        "default_model": "gemini-3.5-flash",
        "models": ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-pro-preview", "gemini-flash-latest"],
        "requires_key": True,
        "default_base_url": "https://generativelanguage.googleapis.com/v1beta",
    },
    "openai": {
        "label": "OpenAI",
        "default_model": "gpt-4o-mini",
        "models": ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"],
        "requires_key": True,
        "default_base_url": "https://api.openai.com/v1",
    },
    "openrouter": {
        "label": "OpenRouter",
        "default_model": "google/gemini-2.5-flash",
        "models": ["google/gemini-2.5-flash", "anthropic/claude-3.5-sonnet", "meta-llama/llama-3.3-70b-instruct"],
        "requires_key": True,
        "default_base_url": "https://openrouter.ai/api/v1",
    },
    "ollama": {
        "label": "Local Ollama Server",
        "default_model": "llama3.1:8b",
        "models": ["llama3.1:8b", "qwen2.5:7b", "mistral:7b"],
        "requires_key": False,
        "default_base_url": "http://127.0.0.1:11434/v1",
    },
    "custom": {
        "label": "Custom OpenAI-Compatible Endpoint",
        "default_model": "gpt-4o-mini",
        "models": [],
        "requires_key": False,
        "default_base_url": "",
    },
}


class LLMNotConfiguredError(Exception):
    """Raised when no real LLM API key or local Ollama endpoint is configured."""


class LLMProviderError(Exception):
    """Raised when an upstream LLM call fails after retries (bad key, rate limit, timeout, etc.)."""

    def __init__(self, message: str, status_code: Optional[int] = None, provider: Optional[str] = None):
        super().__init__(message)
        self.status_code = status_code
        self.provider = provider


def _get_fernet() -> Fernet:
    digest = hashlib.sha256(settings.SECRET_KEY.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_api_key(raw_key: Optional[str]) -> Optional[str]:
    if not raw_key or not raw_key.strip():
        return None
    return _get_fernet().encrypt(raw_key.strip().encode("utf-8")).decode("utf-8")


def decrypt_api_key(enc_key: Optional[str]) -> str:
    if not enc_key:
        return ""
    try:
        return _get_fernet().decrypt(enc_key.encode("utf-8")).decode("utf-8")
    except Exception:
        return ""


def mask_api_key(raw_key: str) -> Optional[str]:
    if not raw_key:
        return None
    if len(raw_key) <= 8:
        return "****"
    return f"{raw_key[:4]}...{raw_key[-4:]}"


def _normalize_model(provider: str, model_name: Optional[str]) -> str:
    preset = PROVIDER_PRESETS.get(provider, PROVIDER_PRESETS["custom"])
    cleaned = (model_name or "").strip()
    if provider == "groq":
        if not cleaned or cleaned in RETIRED_GROQ_MODELS:
            return (settings.GROQ_MODEL or preset["default_model"]).strip()
        return cleaned
    return cleaned or preset["default_model"]


def resolve_runtime_config(db: Optional[Session] = None) -> Dict[str, Any]:
    """Resolve active LLM config from DB first, falling back to environment variables."""
    row: Optional[SystemAIConfig] = None
    if db is not None:
        try:
            row = db.query(SystemAIConfig).order_by(SystemAIConfig.id.asc()).first()
        except Exception:
            row = None

    if row and row.is_enabled:
        provider = (row.provider or "groq").lower()
        api_key = decrypt_api_key(row.api_key_encrypted)
        if not api_key:
            api_key = _env_key_for_provider(provider)
        preset = PROVIDER_PRESETS.get(provider, PROVIDER_PRESETS["custom"])
        base_url = (row.base_url or "").strip() or preset["default_base_url"]
        requires_key = preset["requires_key"]
        is_ready = bool(api_key) if requires_key else bool(base_url)
        if is_ready:
            return {
                "provider": provider,
                "model_name": _normalize_model(provider, row.model_name),
                "api_key": api_key,
                "base_url": base_url.rstrip("/"),
                "temperature": float(row.temperature if row.temperature is not None else 0.2),
                "timeout_seconds": float(row.timeout_seconds if row.timeout_seconds is not None else 25.0),
                "max_retries": int(row.max_retries if row.max_retries is not None else 2),
                "is_configured": True,
                "source": "db_config" if row.api_key_encrypted else "env_fallback",
            }

    # Check environment variables across supported providers (prioritizing DEFAULT_LLM_PROVIDER)
    env_map = {
        "groq": (settings.GROQ_API_KEY, settings.GROQ_MODEL or "openai/gpt-oss-120b"),
        "gemini": (settings.GEMINI_API_KEY, settings.GEMINI_MODEL or "gemini-3.5-flash"),
        "openai": (settings.OPENAI_API_KEY, "gpt-4o-mini"),
        "openrouter": (settings.OPENROUTER_API_KEY, "google/gemini-2.5-flash"),
    }
    preferred = (settings.DEFAULT_LLM_PROVIDER or "groq").lower()
    ordered_provs = [preferred] + [p for p in ["groq", "gemini", "openai", "openrouter"] if p != preferred]
    for prov in ordered_provs:
        if prov not in env_map:
            continue
        key, model = env_map[prov]
        if key and key.strip():
            preset = PROVIDER_PRESETS[prov]
            return {
                "provider": prov,
                "model_name": model,
                "api_key": key.strip(),
                "base_url": preset["default_base_url"].rstrip("/"),
                "temperature": 0.2,
                "timeout_seconds": 25.0,
                "max_retries": 2,
                "is_configured": True,
                "source": "environment",
            }

    if settings.OLLAMA_BASE_URL and settings.OLLAMA_BASE_URL.strip():
        return {
            "provider": "ollama",
            "model_name": "llama3.1:8b",
            "api_key": "",
            "base_url": settings.OLLAMA_BASE_URL.strip().rstrip("/"),
            "temperature": 0.2,
            "timeout_seconds": 30.0,
            "max_retries": 1,
            "is_configured": True,
            "source": "environment",
        }

    default_prov = (row.provider if row else settings.DEFAULT_LLM_PROVIDER) or "groq"
    default_preset = PROVIDER_PRESETS.get(default_prov, PROVIDER_PRESETS["groq"])
    return {
        "provider": default_prov,
        "model_name": _normalize_model(default_prov, row.model_name if row else None),
        "api_key": "",
        "base_url": (row.base_url if row and row.base_url else default_preset["default_base_url"]),
        "temperature": float(row.temperature if row else 0.2),
        "timeout_seconds": float(row.timeout_seconds if row else 25.0),
        "max_retries": int(row.max_retries if row else 2),
        "is_configured": False,
        "source": "unconfigured",
    }


def get_public_ai_config(db: Session) -> Dict[str, Any]:
    """Return non-secret AI configuration & provider presets for frontend display."""
    cfg = resolve_runtime_config(db)
    row = db.query(SystemAIConfig).order_by(SystemAIConfig.id.asc()).first()
    raw_key = decrypt_api_key(row.api_key_encrypted) if row else ""
    if not raw_key:
        raw_key = _env_key_for_provider(cfg["provider"])

    return {
        "provider": cfg["provider"],
        "model_name": cfg["model_name"],
        "base_url": cfg["base_url"],
        "temperature": cfg["temperature"],
        "timeout_seconds": cfg["timeout_seconds"],
        "max_retries": cfg["max_retries"],
        "is_enabled": bool(row.is_enabled) if row else True,
        "is_configured": cfg["is_configured"],
        "config_source": cfg["source"],
        "masked_api_key": mask_api_key(raw_key),
        "presets": PROVIDER_PRESETS,
    }


def _env_key_for_provider(provider: str) -> str:
    return {
        "gemini": settings.GEMINI_API_KEY,
        "groq": settings.GROQ_API_KEY,
        "openai": settings.OPENAI_API_KEY,
        "openrouter": settings.OPENROUTER_API_KEY,
    }.get((provider or "").lower(), "")


def _extract_error_message(resp: httpx.Response, raw_body: Optional[str] = None) -> str:
    text = raw_body if raw_body is not None else resp.text
    try:
        data = json.loads(text) if raw_body is not None else resp.json()
        if isinstance(data, dict):
            err = data.get("error")
            if isinstance(err, dict):
                return err.get("message") or json.dumps(err)
            if isinstance(err, str):
                return err
            if "detail" in data:
                return str(data["detail"])
    except Exception:
        pass
    return (text or "")[:300] or f"HTTP {resp.status_code}"


def _is_permanent_quota_or_auth_error(status_code: int, message: str) -> bool:
    low = (message or "").lower()
    if status_code in (401, 402, 403):
        return True
    # Transient rate-limit messages ("try again in 3.4s") often include a console billing upsell URL;
    # only treat 429 as non-retryable when it explicitly indicates exhausted credits/quota.
    if "rate limit reached" in low or "try again in" in low:
        return False
    if status_code == 429 and any(
        tok in low for tok in ["insufficient_quota", "quota_exceeded", "credit balance is too low", "organization has been restricted"]
    ):
        return True
    return False


def _format_provider_error(provider: str, status_code: int, msg: str) -> str:
    plabel = provider.upper()
    low = (msg or "").lower()
    if status_code in (401, 403):
        return f"{plabel} API key is invalid, expired, or revoked ({status_code}): {msg}. Update your API key in .env or Settings."
    if status_code == 402 or (
        status_code == 429
        and "rate limit reached" not in low
        and "try again in" not in low
        and any(k in low for k in ["insufficient_quota", "quota_exceeded", "credit balance"])
    ):
        return f"{plabel} free-trial quota or credits exhausted ({status_code}): {msg}."
    if status_code == 429:
        return f"{plabel} free-trial rate limit reached (429): {msg}."
    return f"{plabel} API error ({status_code}): {msg}"


def _retry_delay_seconds(resp: httpx.Response, attempt: int, err_msg: str = "") -> float:
    ra = resp.headers.get("retry-after")
    if ra:
        try:
            return max(0.3, min(10.0, float(ra)))
        except Exception:
            pass
    m = re.search(r"try again in\s+(\d+(?:\.\d+)?)\s*s", err_msg or "", flags=re.IGNORECASE)
    if m:
        try:
            return max(0.4, min(10.0, float(m.group(1)) + 0.3))
        except Exception:
            pass
    return min(5.0, 0.9 * (2 ** attempt))


def _strip_thinking_tags(text: str) -> str:
    if not text:
        return ""
    cleaned = re.sub(r"<think>[\s\S]*?</think>", "", text, flags=re.IGNORECASE).strip()
    return cleaned or text.strip()


def _prepare_vision_image_b64(image_bytes: bytes, mime_type: str) -> Tuple[str, str]:
    """Resize/pad image so Groq Vision requirements (>=32px) and free-trial token limits stay optimal."""
    try:
        img = Image.open(io.BytesIO(image_bytes))
        try:
            img = ImageOps.exif_transpose(img)
        except Exception:
            pass
        img = img.convert("RGB")
        w, h = img.size
        if w < 32 or h < 32:
            canvas = Image.new("RGB", (max(32, w), max(32, h)), (240, 240, 240))
            canvas.paste(img, (0, 0))
            img = canvas
        elif max(w, h) > 768:
            img.thumbnail((768, 768))
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=82, optimize=True)
        return base64.b64encode(buf.getvalue()).decode("utf-8"), "image/jpeg"
    except Exception:
        return base64.b64encode(image_bytes).decode("utf-8"), (mime_type or "image/jpeg")


def _build_gemini_contents(messages: List[Dict[str, str]]) -> List[Dict[str, Any]]:
    contents: List[Dict[str, Any]] = []
    for m in messages:
        role = "model" if m.get("role") == "assistant" else "user"
        text = str(m.get("content") or "").strip()
        if not text:
            continue
        contents.append({"role": role, "parts": [{"text": text}]})
    return contents


def _build_openai_messages(messages: List[Dict[str, str]], system_prompt: str) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    if system_prompt:
        out.append({"role": "system", "content": system_prompt})
    for m in messages:
        role = "assistant" if m.get("role") == "assistant" else "user"
        text = str(m.get("content") or "").strip()
        if text:
            out.append({"role": role, "content": text})
    return out


def chat_completion(
    messages: List[Dict[str, str]],
    system_prompt: str,
    db: Optional[Session] = None,
    json_mode: bool = False,
    temperature: Optional[float] = None,
    max_tokens: int = 1400,
    override_cfg: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Execute a synchronous multi-turn chat completion against the configured real LLM
    with exponential backoff retries and explicit error reporting.
    """
    cfg = override_cfg or resolve_runtime_config(db)
    if not cfg.get("is_configured"):
        raise LLMNotConfiguredError(
            "No live LLM provider is configured. Set GEMINI_API_KEY / GROQ_API_KEY / OPENAI_API_KEY "
            "in .env or configure your AI Provider in System Settings."
        )

    provider = cfg["provider"]
    model = cfg["model_name"]
    api_key = cfg.get("api_key", "")
    base_url = cfg["base_url"].rstrip("/")
    temp = cfg["temperature"] if temperature is None else temperature
    timeout = float(cfg.get("timeout_seconds") or 25.0)
    max_retries = max(0, int(cfg.get("max_retries") or 2))

    last_error: Optional[Exception] = None
    t_start = time.perf_counter()

    for attempt in range(max_retries + 1):
        try:
            with httpx.Client(timeout=timeout) as client:
                if provider == "gemini":
                    url = f"{base_url}/models/{model}:generateContent?key={api_key}"
                    gen_cfg: Dict[str, Any] = {
                        "temperature": temp,
                        "maxOutputTokens": max(max_tokens, 2048 if json_mode else 1024),
                    }
                    if json_mode:
                        gen_cfg["responseMimeType"] = "application/json"
                    payload: Dict[str, Any] = {
                        "contents": _build_gemini_contents(messages),
                        "generationConfig": gen_cfg,
                    }
                    if system_prompt:
                        payload["systemInstruction"] = {"parts": [{"text": system_prompt}]}

                    resp = client.post(url, json=payload)
                    if resp.status_code == 404 and model in ("gemini-2.5-flash", "gemini-2.0-flash"):
                        model = "gemini-3.5-flash-lite"
                        continue
                    err_msg = _extract_error_message(resp) if resp.status_code != 200 else ""
                    if (
                        resp.status_code in (429, 500, 502, 503, 504)
                        and not _is_permanent_quota_or_auth_error(resp.status_code, err_msg)
                        and attempt < max_retries
                    ):
                        time.sleep(_retry_delay_seconds(resp, attempt, err_msg))
                        continue
                    if resp.status_code != 200:
                        raise LLMProviderError(
                            _format_provider_error(provider, resp.status_code, err_msg),
                            status_code=resp.status_code,
                            provider=provider,
                        )
                    data = resp.json()
                    cands = data.get("candidates") or []
                    if not cands:
                        raise LLMProviderError("Gemini returned empty candidates.", provider=provider)
                    parts = (cands[0].get("content") or {}).get("parts") or []
                    non_thought = [p.get("text", "") for p in parts if not p.get("thought")]
                    text = "".join(non_thought if non_thought else [p.get("text", "") for p in parts]).strip()
                    usage = data.get("usageMetadata") or {}
                    tokens = usage.get("totalTokenCount")
                else:
                    # OpenAI-compatible (OpenAI, Groq, OpenRouter, Ollama, Custom)
                    url = f"{base_url}/chat/completions"
                    headers = {"Content-Type": "application/json"}
                    if api_key:
                        headers["Authorization"] = f"Bearer {api_key}"
                    if provider == "openrouter":
                        headers["HTTP-Referer"] = "https://ffc-reclamation-system.vercel.app"
                        headers["X-Title"] = "FFC Valve Reclamation AI"

                    payload = {
                        "model": model,
                        "messages": _build_openai_messages(messages, system_prompt),
                        "temperature": temp,
                        "max_tokens": max_tokens,
                    }
                    if json_mode and provider in ("openai", "groq", "openrouter"):
                        payload["response_format"] = {"type": "json_object"}

                    resp = client.post(url, headers=headers, json=payload)
                    if resp.status_code == 404 and provider == "groq" and model != "openai/gpt-oss-120b":
                        model = settings.GROQ_MODEL or "openai/gpt-oss-120b"
                        continue
                    err_msg = _extract_error_message(resp) if resp.status_code != 200 else ""
                    if (
                        resp.status_code in (429, 500, 502, 503, 504)
                        and not _is_permanent_quota_or_auth_error(resp.status_code, err_msg)
                        and attempt < max_retries
                    ):
                        time.sleep(_retry_delay_seconds(resp, attempt, err_msg))
                        continue
                    if resp.status_code != 200:
                        raise LLMProviderError(
                            _format_provider_error(provider, resp.status_code, err_msg),
                            status_code=resp.status_code,
                            provider=provider,
                        )
                    data = resp.json()
                    choices = data.get("choices") or []
                    if not choices:
                        raise LLMProviderError(f"{provider.upper()} returned empty choices.", provider=provider)
                    text = _strip_thinking_tags((choices[0].get("message") or {}).get("content") or "")
                    usage = data.get("usage") or {}
                    tokens = usage.get("total_tokens")

                latency_ms = int((time.perf_counter() - t_start) * 1000)
                return {
                    "text": text,
                    "provider": provider,
                    "model": model,
                    "tokens_used": tokens,
                    "latency_ms": latency_ms,
                }
        except (httpx.TimeoutException, httpx.ConnectError) as net_err:
            last_error = net_err
            if attempt < max_retries:
                time.sleep(0.8 * (2 ** attempt))
                continue
            raise LLMProviderError(
                f"Network/timeout error contacting {provider.upper()} ({base_url}): {net_err}",
                provider=provider,
            )
        except LLMProviderError:
            raise
        except Exception as exc:
            last_error = exc
            raise LLMProviderError(f"Unexpected {provider.upper()} error: {exc}", provider=provider)

    raise LLMProviderError(f"LLM call failed after retries: {last_error}", provider=provider)


async def stream_chat_completion(
    messages: List[Dict[str, str]],
    system_prompt: str,
    db: Optional[Session] = None,
    temperature: Optional[float] = None,
    max_tokens: int = 1600,
) -> AsyncIterator[Dict[str, Any]]:
    """
    Async token-streaming generator yielding {"type": "delta", "text": "..."}
    and final {"type": "done", "provider": ..., "model": ..., "latency_ms": ...}.
    """
    cfg = resolve_runtime_config(db)
    if not cfg.get("is_configured"):
        raise LLMNotConfiguredError(
            "No live LLM provider is configured. Configure Gemini, Groq, OpenAI, or Ollama in System Settings."
        )

    provider = cfg["provider"]
    model = cfg["model_name"]
    api_key = cfg.get("api_key", "")
    base_url = cfg["base_url"].rstrip("/")
    temp = cfg["temperature"] if temperature is None else temperature
    timeout = float(cfg.get("timeout_seconds") or 30.0)
    max_retries = max(0, int(cfg.get("max_retries") or 2))
    t_start = time.perf_counter()

    async with httpx.AsyncClient(timeout=timeout) as client:
        for attempt in range(max_retries + 1):
            try:
                if provider == "gemini":
                    url = f"{base_url}/models/{model}:streamGenerateContent?alt=sse&key={api_key}"
                    payload: Dict[str, Any] = {
                        "contents": _build_gemini_contents(messages),
                        "generationConfig": {"temperature": temp, "maxOutputTokens": max_tokens},
                    }
                    if system_prompt:
                        payload["systemInstruction"] = {"parts": [{"text": system_prompt}]}

                    async with client.stream("POST", url, json=payload) as resp:
                        if resp.status_code != 200:
                            body = (await resp.aread()).decode("utf-8", errors="ignore")
                            err_msg = _extract_error_message(resp, body)
                            if (
                                resp.status_code in (429, 500, 502, 503, 504)
                                and not _is_permanent_quota_or_auth_error(resp.status_code, err_msg)
                                and attempt < max_retries
                            ):
                                await asyncio.sleep(_retry_delay_seconds(resp, attempt, err_msg))
                                continue
                            raise LLMProviderError(
                                _format_provider_error(provider, resp.status_code, err_msg),
                                status_code=resp.status_code,
                                provider=provider,
                            )
                        async for line in resp.aiter_lines():
                            if not line or not line.startswith("data:"):
                                continue
                            raw = line[5:].strip()
                            if not raw or raw == "[DONE]":
                                continue
                            try:
                                chunk = json.loads(raw)
                                for cand in chunk.get("candidates") or []:
                                    for part in (cand.get("content") or {}).get("parts") or []:
                                        if part.get("thought"):
                                            continue
                                        delta = part.get("text")
                                        if delta:
                                            yield {"type": "delta", "text": delta}
                            except Exception:
                                continue
                else:
                    url = f"{base_url}/chat/completions"
                    headers = {"Content-Type": "application/json"}
                    if api_key:
                        headers["Authorization"] = f"Bearer {api_key}"
                    if provider == "openrouter":
                        headers["HTTP-Referer"] = "https://ffc-reclamation-system.vercel.app"
                        headers["X-Title"] = "FFC Valve Reclamation AI"

                    payload = {
                        "model": model,
                        "messages": _build_openai_messages(messages, system_prompt),
                        "temperature": temp,
                        "max_tokens": max_tokens,
                        "stream": True,
                    }
                    async with client.stream("POST", url, headers=headers, json=payload) as resp:
                        if resp.status_code == 404 and provider == "groq" and model != "openai/gpt-oss-120b":
                            model = settings.GROQ_MODEL or "openai/gpt-oss-120b"
                            continue
                        if resp.status_code != 200:
                            body = (await resp.aread()).decode("utf-8", errors="ignore")
                            err_msg = _extract_error_message(resp, body)
                            if (
                                resp.status_code in (429, 500, 502, 503, 504)
                                and not _is_permanent_quota_or_auth_error(resp.status_code, err_msg)
                                and attempt < max_retries
                            ):
                                await asyncio.sleep(_retry_delay_seconds(resp, attempt, err_msg))
                                continue
                            raise LLMProviderError(
                                _format_provider_error(provider, resp.status_code, err_msg),
                                status_code=resp.status_code,
                                provider=provider,
                            )
                        async for line in resp.aiter_lines():
                            if not line or not line.startswith("data:"):
                                continue
                            raw = line[5:].strip()
                            if not raw or raw == "[DONE]":
                                continue
                            try:
                                chunk = json.loads(raw)
                                for ch in chunk.get("choices") or []:
                                    delta = (ch.get("delta") or {}).get("content")
                                    if delta:
                                        yield {"type": "delta", "text": delta}
                            except Exception:
                                continue
                break
            except (httpx.TimeoutException, httpx.ConnectError) as net_err:
                if attempt < max_retries:
                    await asyncio.sleep(0.8 * (2 ** attempt))
                    continue
                raise LLMProviderError(
                    f"Network/timeout error contacting {provider.upper()} ({base_url}): {net_err}",
                    provider=provider,
                )

    latency_ms = int((time.perf_counter() - t_start) * 1000)
    yield {
        "type": "done",
        "provider": provider,
        "model": model,
        "latency_ms": latency_ms,
    }


def vision_json(
    image_bytes: bytes,
    mime_type: str,
    prompt: str,
    db: Optional[Session] = None,
) -> Dict[str, Any]:
    """Send image + prompt to active multimodal Vision LLM (Groq qwen3.8 / Gemini / OpenAI / OpenRouter)."""
    cfg = resolve_runtime_config(db)
    if not cfg.get("is_configured"):
        raise LLMNotConfiguredError("No live Vision LLM configured.")

    provider = cfg["provider"]
    model = cfg["model_name"]
    if provider == "groq":
        # Text-only Groq reasoning models (gpt-oss-120b/20b) reject image_url; automatically route to Groq's multimodal vision model
        preset = PROVIDER_PRESETS.get("groq", {})
        vision_model = (settings.GROQ_VISION_MODEL or preset.get("vision_model") or "qwen/qwen3.8-27b").strip()
        if "qwen" not in model.lower() and "vision" not in model.lower() and "scout" not in model.lower():
            model = vision_model

    api_key = cfg.get("api_key", "")
    base_url = cfg["base_url"].rstrip("/")
    timeout = float(cfg.get("timeout_seconds") or 25.0)
    max_retries = max(0, int(cfg.get("max_retries") or 2))
    b64, safe_mime = _prepare_vision_image_b64(image_bytes, mime_type)

    with httpx.Client(timeout=timeout) as client:
        for attempt in range(max_retries + 1):
            try:
                if provider == "gemini":
                    url = f"{base_url}/models/{model}:generateContent?key={api_key}"
                    payload = {
                        "contents": [{
                            "parts": [
                                {"text": prompt},
                                {"inline_data": {"mime_type": safe_mime, "data": b64}},
                            ]
                        }],
                        "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"},
                    }
                    resp = client.post(url, json=payload)
                    err_msg = _extract_error_message(resp) if resp.status_code != 200 else ""
                    if (
                        resp.status_code in (429, 500, 502, 503, 504)
                        and not _is_permanent_quota_or_auth_error(resp.status_code, err_msg)
                        and attempt < max_retries
                    ):
                        time.sleep(_retry_delay_seconds(resp, attempt, err_msg))
                        continue
                    if resp.status_code != 200:
                        raise LLMProviderError(_format_provider_error(provider, resp.status_code, err_msg), resp.status_code, provider)
                    raw_text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                    return {"data": _parse_json_lenient(raw_text), "provider": provider, "model": model}
                else:
                    url = f"{base_url}/chat/completions"
                    headers = {"Content-Type": "application/json"}
                    if api_key:
                        headers["Authorization"] = f"Bearer {api_key}"
                    payload = {
                        "model": model,
                        "messages": [{
                            "role": "user",
                            "content": [
                                {"type": "text", "text": prompt},
                                {"type": "image_url", "image_url": {"url": f"data:{safe_mime};base64,{b64}"}},
                            ],
                        }],
                        "temperature": 0.1,
                        "max_tokens": 450,
                    }
                    resp = client.post(url, headers=headers, json=payload)
                    err_msg = _extract_error_message(resp) if resp.status_code != 200 else ""
                    if (
                        resp.status_code in (429, 500, 502, 503, 504)
                        and not _is_permanent_quota_or_auth_error(resp.status_code, err_msg)
                        and attempt < max_retries
                    ):
                        time.sleep(_retry_delay_seconds(resp, attempt, err_msg))
                        continue
                    if resp.status_code != 200:
                        raise LLMProviderError(_format_provider_error(provider, resp.status_code, err_msg), resp.status_code, provider)
                    raw_text = _strip_thinking_tags(resp.json()["choices"][0]["message"]["content"])
                    return {"data": _parse_json_lenient(raw_text), "provider": provider, "model": model}
            except (httpx.TimeoutException, httpx.ConnectError) as net_err:
                if attempt < max_retries:
                    time.sleep(0.8 * (2 ** attempt))
                    continue
                raise LLMProviderError(f"Vision network/timeout error contacting {provider.upper()}: {net_err}", provider=provider)
    raise LLMProviderError(f"Vision call failed after retries contacting {provider.upper()}.", provider=provider)


def _parse_json_lenient(text: str) -> Dict[str, Any]:
    cleaned = (text or "").strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:].strip()
    try:
        return json.loads(cleaned)
    except Exception:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            return json.loads(cleaned[start : end + 1])
        raise ValueError(f"Model did not return valid JSON: {cleaned[:200]}")


def test_llm_connection(db: Session, override_payload: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Run a live diagnostic ping against the configured or candidate LLM provider."""
    cfg = resolve_runtime_config(db)
    if override_payload:
        prov = (override_payload.get("provider") or cfg["provider"]).lower()
        preset = PROVIDER_PRESETS.get(prov, PROVIDER_PRESETS["custom"])
        cand_key = (override_payload.get("api_key") or "").strip() or cfg.get("api_key") or _env_key_for_provider(prov)
        cand_base = (override_payload.get("base_url") or "").strip() or preset["default_base_url"]
        cfg = {
            "provider": prov,
            "model_name": (override_payload.get("model_name") or preset["default_model"]).strip(),
            "api_key": cand_key,
            "base_url": cand_base.rstrip("/"),
            "temperature": 0.0,
            "timeout_seconds": 15.0,
            "max_retries": 0,
            "is_configured": bool(cand_key) if preset["requires_key"] else bool(cand_base),
        }

    res = chat_completion(
        messages=[{"role": "user", "content": "Reply with exactly: FFC_AI_ONLINE"}],
        system_prompt="You are a diagnostic connectivity check. Respond concisely.",
        db=db,
        temperature=0.0,
        max_tokens=400,
        override_cfg=cfg,
    )
    return {
        "success": True,
        "provider": res["provider"],
        "model": res["model"],
        "latency_ms": res["latency_ms"],
        "tokens_used": res.get("tokens_used"),
        "reply": res["text"],
    }
