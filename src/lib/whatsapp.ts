const DUMMY_WHATSAPP_DIGITS = new Set([
  '254700000001',
  '254700000002',
  '254712345678',
  '254723456789',
  '254734567890',
  '254745678901',
]);

/**
 * Normalizes a phone/WhatsApp number to international digits (no leading `+`),
 * converting Kenyan 07XXXXXXXX / 01XXXXXXXX formats to 254XXXXXXXXX.
 * Returns null if empty, malformed, or a known dummy placeholder.
 */
export function normalizeWhatsAppDigits(raw?: string | null): string | null {
  let digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return null;

  if ((digits.startsWith('07') || digits.startsWith('01')) && digits.length === 10) {
    digits = `254${digits.slice(1)}`;
  } else if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    digits = `254${digits}`;
  }

  if (digits.length < 10 || digits.length > 15) return null;
  if (DUMMY_WHATSAPP_DIGITS.has(digits)) return null;
  return digits;
}

export function formatWhatsAppDisplay(raw?: string | null): string | null {
  const digits = normalizeWhatsAppDigits(raw);
  return digits ? `+${digits}` : null;
}

export function buildWhatsAppUrl(raw?: string | null, message?: string): string | null {
  const digits = normalizeWhatsAppDigits(raw);
  if (!digits) return null;
  return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
}
