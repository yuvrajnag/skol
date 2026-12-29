import { Platform, Share } from 'react-native';

export async function shareOrDownloadTextDocument(
  fileName: string,
  textContent: string,
): Promise<void> {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  await Share.share({
    title: fileName,
    message: textContent,
  });
}

export function printOrOpenHtmlDocument(htmlContent: string): void {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const win = window.open('', '_blank', 'width=720,height=900');
    if (win) {
      win.document.write(htmlContent);
      win.document.close();
      win.focus();
      win.print();
    }
  }
}

export function encodeTextToBase64(input: string): string {
  if (typeof btoa === 'function') {
    const bytes = encodeURIComponent(input).replace(/%([0-9A-F]{2})/g, (_, hex: string) =>
      String.fromCharCode(parseInt(hex, 16)),
    );
    return btoa(bytes);
  }
  const buf = (globalThis as { Buffer?: { from: (s: string, enc: string) => { toString: (e: string) => string } } }).Buffer;
  if (buf) return buf.from(input, 'utf8').toString('base64');
  return input;
}
