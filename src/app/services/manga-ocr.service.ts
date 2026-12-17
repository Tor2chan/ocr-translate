import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { dataUrlToFile } from '../utils/data-url';

const SERVICE_URL_STORAGE = 'manga-ocr-service-url';
export const DEFAULT_MANGA_OCR_URL = 'http://localhost:8000';

@Injectable({ providedIn: 'root' })
export class MangaOcrService {
  private readonly http = inject(HttpClient);

  serviceUrl = localStorage.getItem(SERVICE_URL_STORAGE) ?? DEFAULT_MANGA_OCR_URL;

  setServiceUrl(url: string): void {
    this.serviceUrl = url.trim().replace(/\/+$/, '') || DEFAULT_MANGA_OCR_URL;
    localStorage.setItem(SERVICE_URL_STORAGE, this.serviceUrl);
  }

  async recognize(dataUrl: string): Promise<string> {
    const form = new FormData();
    form.append('file', dataUrlToFile(dataUrl, 'snippet.png'));

    const response = await firstValueFrom(
      this.http.post<{ text?: string }>(`${this.serviceUrl}/ocr`, form)
    );
    return (response?.text ?? '').trim();
  }
}
