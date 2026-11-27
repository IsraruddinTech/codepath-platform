export function getFriendlyErrorTip(errorName: string, errorMessage = ''): string {
  const combined = `${errorName} ${errorMessage}`.trim();

  if (errorName === 'ReferenceError' || combined.includes('is not defined')) {
    const match = errorMessage.match(/(\w+)\s+is not defined/);
    const varName = match ? `"${match[1]}"` : 'variabel/fungsi tersebut';
    return `Tips: ${varName} belum dideklarasikan atau ada salah ketik (huruf besar/kecil berpengaruh di JavaScript). Pastikan sudah dibuat dengan let/const/function.`;
  }

  if (
    errorName === 'SyntaxError' ||
    combined.includes('SyntaxError') ||
    combined.includes('Unexpected token') ||
    combined.includes('Unexpected')
  ) {
    return 'Tips: Ada simbol sintaks yang salah atau tanda kurung/kurawal/kutip yang belum tertutup. Periksa kembali baris kode yang ditandai.';
  }

  if (errorName === 'TypeError' || combined.includes('is not a function')) {
    if (combined.includes('is not a function')) {
      return 'Tips: Kamu memanggil sesuatu yang bukan fungsi. Periksa kembali nama fungsi atau tipe data variabel sebelum memanggil method.';
    }
    return 'Tips: Tipe data tidak sesuai (TypeError). Pastikan operasi atau method dipanggil pada tipe data yang benar (misal string atau array).';
  }

  if (
    errorName === 'TimeoutError' ||
    combined.includes('timed out') ||
    combined.includes('Timeout') ||
    combined.includes('Batas waktu')
  ) {
    return 'Tips: Batas waktu eksekusi habis! Kemungkinan ada loop tanpa henti (infinite loop) seperti while(true) tanpa kondisi berhenti.';
  }

  if (errorName === 'SecurityError' || combined.includes('dilarang') || combined.includes('keamanan')) {
    return 'Tips: Gunakan sintaks JavaScript dasar saja tanpa mengakses API sistem atau properti internal yang dibatasi oleh sandbox.';
  }

  return 'Tips: Periksa kembali logika, nama variabel, dan nilai return pada fungsi kamu.';
}
