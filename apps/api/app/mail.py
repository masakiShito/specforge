"""Sending mail through whichever SMTP server the environment names."""

import logging
import os
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid

logger = logging.getLogger(__name__)

TIMEOUT_SECONDS = 20


def send_mail(to: str, subject: str, body: str) -> None:
    """
    Send a plain text mail. Meant to run after the response, so failures are logged.

    Without SMTP_HOST the mail is printed instead, so that development needs no
    mail server.
    """
    host = os.getenv("SMTP_HOST")
    if not host:
        print(f"SMTP_HOST is not set. Mail not sent:\nTo: {to}\n{subject}\n\n{body}", flush=True)
        return

    user = os.getenv("SMTP_USER", "")
    sender = os.getenv("MAIL_FROM") or user
    message = EmailMessage()
    message["From"] = formataddr(("SpecForge", sender))
    message["To"] = to
    message["Subject"] = subject
    message["Date"] = formatdate()
    message["Message-ID"] = make_msgid(domain=sender.rpartition("@")[2])
    message.set_content(body)

    try:
        with _connect(host, int(os.getenv("SMTP_PORT") or 465)) as server:
            if user:
                server.login(user, os.getenv("SMTP_PASSWORD", ""))
            server.send_message(message)
    except Exception:
        # The body holds a secret link, so it stays out of the log.
        logger.exception("Could not send mail %r", subject)


def _connect(host: str, port: int) -> smtplib.SMTP:
    """Connect encrypted: from the start on port 465, by STARTTLS on any other."""
    context = ssl.create_default_context()
    if port == 465:
        return smtplib.SMTP_SSL(host, port, timeout=TIMEOUT_SECONDS, context=context)
    server = smtplib.SMTP(host, port, timeout=TIMEOUT_SECONDS)
    try:
        server.starttls(context=context)
    except Exception:
        server.close()
        raise
    return server
