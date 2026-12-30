import base64
import hashlib
import ecdsa
from ecdsa import util
import jwt
import hmac
from datetime import datetime, timedelta, timezone
from typing import Any
from passlib.context import CryptContext

from app.core.config import settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


ALGORITHM = "HS256"


def create_access_token(subject: str | Any, expires_delta: timedelta) -> str:
    expire = datetime.now(timezone.utc) + expires_delta
    to_encode = {"exp": expire, "sub": str(subject)}
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def verify_activation_token(token: str) -> str:
    ''' Defined for verify email activation token '''
    decoded_token = jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])
    return str(decoded_token["sub"])

def verify_acquiring_webhook_signature(
  pubkey_b64: str,
  x_sign_b64: str,
  body: bytes
) -> bool | None:
  try:
    vk = ecdsa.VerifyingKey.from_pem(
      base64.b64decode(pubkey_b64).decode()
    )
    return vk.verify(
      base64.b64decode(x_sign_b64),
      body,
      sigdecode=util.sigdecode_der,
      hashfunc=hashlib.sha256
    )
  except (ValueError, ecdsa.BadSignatureError, ecdsa.MalformedPointError):
    return False
  
def verify_pch_webhook_signature(
    signature: str,
    body: bytes,
    secret: str,
) -> bool:
    expected_signature = create_monobank_signature(
        body=body,
        secret=secret,
    )

    return hmac.compare_digest(expected_signature, signature)

def create_monobank_signature(
  body: bytes,
  secret: str,
) -> str:
  signature = hmac.new(
    secret.encode("utf-8"),
    body,
    hashlib.sha256,
  ).digest()

  return base64.b64encode(signature).decode("utf-8")