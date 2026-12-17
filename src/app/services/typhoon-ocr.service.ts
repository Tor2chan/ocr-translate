import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { dataUrlToFile } from '../utils/data-url';

const API_KEY_STORAGE = 'typhoon-ocr-api-key';
const ENABLED_STORAGE = 'typhoon-ocr-enabled';

// Default key bundled for convenience – it can be replaced from the OCR settings panel.
const DEFAULT_API_KEY = 'sk-oT5VPoXhhVVBofnGXMEflD66WXCLdSktwKzvWLYRNfEWNerr';

interface TyphoonOcrPage {
  success?: boolean;
  message?: {
    choices?: Array<{ message?: { content?: string } }>;
  };
  error?: string;
  filename?: string;
}

interface TyphoonOcrResponse {
  results?: TyphoonOcrPage[];
}

@Injectable({ providedIn: 'root' })
export class TyphoonOcrService {
  private readonly http = inject(HttpClient);

  apiKey = localStorage.getItem(API_KEY_STORAGE) ?? DEFAULT_API_KEY;
  enabled = localStorage.getItem(ENABLED_STORAGE) !== 'false';

  get isReady(): boolean {
    return this.enabled && this.apiKey.length > 0;
  }

  setApiKey(key: string): void {
    this.apiKey = key.trim();
    if (this.apiKey) {
      localStorage.setItem(API_KEY_STORAGE, this.apiKey);
    } else {
      localStorage.removeItem(API_KEY_STORAGE);
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    localStorage.setItem(ENABLED_STORAGE, String(enabled));
  }

  async recognize(dataUrl: string): Promise<string> {
    if (!this.apiKey) {
      throw new Error('missing-typhoon-api-key');
    }

    const form = new FormData();
    form.append('file', dataUrlToFile(dataUrl, 'snippet.png'));
    form.append('model', 'typhoon-ocr');
    form.append('task_type', 'default');
    form.append('max_tokens', '16384');
    form.append('temperature', '0.1');
    form.append('top_p', '0.6');
    form.append('repetition_penalty', '1.2');

    const headers = new HttpHeaders({ Authorization: `Bearer ${this.apiKey}` });
    const response = await firstValueFrom(
      this.http.post<TyphoonOcrResponse>('https://api.opentyphoon.ai/v1/ocr', form, { headers })
    );

    const texts: string[] = [];
    const errors: string[] = [];

    for (const page of response?.results ?? []) {
      if (page.success) {
        const content = page.message?.choices?.[0]?.message?.content ?? '';
        texts.push(this.extractNaturalText(content));
      } else {
        errors.push(page.error ?? `ไม่ทราบสาเหตุ (${page.filename ?? 'ไฟล์'})`);
      }
    }

    if (!texts.length && errors.length) {
      throw new Error(errors.join(', '));
    }

    return texts.join('\n').trim();
  }

  private extractNaturalText(content: string): string {
    try {
      const parsed = JSON.parse(content) as { natural_text?: string };
      return parsed.natural_text ?? content;
    } catch {
      return content;
    }
  }
}
