import base64
import hashlib
from cryptography.fernet import Fernet
from django.conf import settings

ENCRYPTION_PREFIX = "enc:v1:"


def _get_fernet() -> Fernet:
    raw_key = getattr(settings, "FIELD_ENCRYPTION_KEY", "") or settings.SECRET_KEY
    digest = hashlib.sha256(raw_key.encode("utf-8")).digest()
    fernet_key = base64.urlsafe_b64encode(digest)
    return Fernet(fernet_key)


def encrypt_value(plaintext: str) -> str:
    if not plaintext:
        return plaintext
    if plaintext.startswith(ENCRYPTION_PREFIX):
        return plaintext
    token = _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")
    return f"{ENCRYPTION_PREFIX}{token}"


def decrypt_value(ciphertext: str) -> str:
    if not ciphertext:
        return ciphertext
    if not ciphertext.startswith(ENCRYPTION_PREFIX):
        return ciphertext
    token = ciphertext[len(ENCRYPTION_PREFIX):].encode("utf-8")
    return _get_fernet().decrypt(token).decode("utf-8")


def encrypt_variables_list(variables):
    if not isinstance(variables, list):
        return variables
    encrypted = []
    for item in variables:
        if isinstance(item, dict):
            entry = dict(item)
            val = entry.get("value")
            if isinstance(val, str):
                entry["value"] = encrypt_value(val)
            encrypted.append(entry)
        else:
            encrypted.append(item)
    return encrypted


def decrypt_variables_list(variables):
    if not isinstance(variables, list):
        return variables
    decrypted = []
    for item in variables:
        if isinstance(item, dict):
            entry = dict(item)
            val = entry.get("value")
            if isinstance(val, str):
                entry["value"] = decrypt_value(val)
            decrypted.append(entry)
        else:
            decrypted.append(item)
    return decrypted
