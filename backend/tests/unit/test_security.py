"""
Security Unit Tests:
- Server-side @thapar.edu email domain validation
- HMAC-SHA256 QR payload generation & constant-time signature verification
- Anti-tampering defense (payload modification, signature corruption)
- Anti-replay and expiry defense
"""
import base64
import json
import time
import pytest

from app.utils.security import (
    validate_college_email,
    generate_qr_payload,
    verify_qr_payload,
    generate_ticket_number,
)


class TestEmailDomainValidation:
    """Test strict institutional email validation."""

    def test_valid_thapar_emails(self):
        valid_cases = [
            "student@thapar.edu",
            "first.last@thapar.edu",
            "102203042@thapar.edu",
            "faculty_phys@thapar.edu",
            "STUDENT@THAPAR.EDU",  # Case insensitivity
            "  user@thapar.edu  ", # Whitespace trimming
        ]
        for email in valid_cases:
            assert validate_college_email(email) is True, f"Failed for valid email: {email}"

    def test_invalid_domains_rejected(self):
        invalid_cases = [
            "user@gmail.com",
            "user@yahoo.com",
            "user@outlook.com",
            "user@thapar.edu.attacker.com",   # Subdomain bypass attempt
            "user@evilthapar.edu",            # Suffix collision attempt
            "user@thapar.edu.org",
            "user@iitb.ac.in",                # Other institutions rejected if not in allowlist
            "user",                           # Malformed
            "@thapar.edu",                    # Missing local part
            "user@.thapar.edu",
            "",
            None,
        ]
        for email in invalid_cases:
            assert validate_college_email(email) is False, f"Failed to reject invalid email: {email}"


class TestQRCodeSecurity:
    """Test cryptographic QR signing, verification, and tamper detection."""

    def test_generate_and_verify_valid_qr(self):
        payload_str = generate_qr_payload(
            ticket_id="11111111-1111-1111-1111-111111111111",
            booking_id="22222222-2222-2222-2222-222222222222",
            event_id="33333333-3333-3333-3333-333333333333",
            user_id="44444444-4444-4444-4444-444444444444",
            issued_at=int(time.time()),
            expires_at=int(time.time()) + 3600,
        )

        assert payload_str.startswith("v1:")
        parts = payload_str.split(":", 2)
        assert len(parts) == 3

        # Verify decoding succeeds
        decoded = verify_qr_payload(payload_str)
        assert decoded["tid"] == "11111111-1111-1111-1111-111111111111"
        assert decoded["bid"] == "22222222-2222-2222-2222-222222222222"
        assert decoded["eid"] == "33333333-3333-3333-3333-333333333333"
        assert decoded["uid"] == "44444444-4444-4444-4444-444444444444"
        assert "nonce" in decoded

    def test_tampered_payload_rejected(self):
        """Attacker intercepts QR and changes user ID or ticket ID."""
        valid_qr = generate_qr_payload(
            ticket_id="ticket-01",
            booking_id="bkg-01",
            event_id="evt-01",
            user_id="user-01",
        )
        version, b64_payload, signature = valid_qr.split(":", 2)

        # Decode, tamper, re-encode base64 without knowing secret key
        padding = 4 - len(b64_payload) % 4
        payload_data = json.loads(base64.urlsafe_b64decode(b64_payload + "=" * padding).decode())
        payload_data["tid"] = "forged-ticket-999"  # Tampering attempt

        tampered_b64 = base64.urlsafe_b64encode(json.dumps(payload_data, sort_keys=True).encode()).decode().rstrip("=")
        tampered_qr = f"{version}:{tampered_b64}:{signature}"

        with pytest.raises(ValueError, match="Invalid or expired QR code"):
            verify_qr_payload(tampered_qr)

    def test_tampered_signature_rejected(self):
        """Attacker modifies HMAC signature."""
        valid_qr = generate_qr_payload(
            ticket_id="ticket-01",
            booking_id="bkg-01",
            event_id="evt-01",
            user_id="user-01",
        )
        version, b64_payload, signature = valid_qr.split(":", 2)

        # Invert last character of HMAC
        corrupted_sig = signature[:-1] + ("0" if signature[-1] != "0" else "1")
        corrupted_qr = f"{version}:{b64_payload}:{corrupted_sig}"

        with pytest.raises(ValueError, match="Invalid or expired QR code"):
            verify_qr_payload(corrupted_qr)

    def test_expired_qr_code_rejected(self):
        """QR code past its expiration time must be rejected."""
        past_time = int(time.time()) - 3600
        expired_qr = generate_qr_payload(
            ticket_id="ticket-01",
            booking_id="bkg-01",
            event_id="evt-01",
            user_id="user-01",
            issued_at=past_time - 3600,
            expires_at=past_time,  # Expired 1 hr ago
        )

        with pytest.raises(ValueError, match="Invalid or expired QR code"):
            verify_qr_payload(expired_qr)

    def test_nonce_randomness(self):
        """Two tickets with identical parameters must yield different QR strings due to nonces."""
        qr_1 = generate_qr_payload("t1", "b1", "e1", "u1")
        qr_2 = generate_qr_payload("t1", "b1", "e1", "u1")
        assert qr_1 != qr_2, "Identical tickets produced same QR (nonce missing/static)"


class TestTicketNumberGenerator:
    def test_ticket_number_format(self):
        seq = 42
        num = generate_ticket_number(seq)
        current_year = time.strftime("%Y")
        assert num == f"AST-{current_year}-00042"
