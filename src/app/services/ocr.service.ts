import { Injectable, NgZone, inject } from '@angular/core';
import { createWorker } from 'tesseract.js';

export interface OcrProgress {
  status: string;
  progress: number;
}

export interface OcrResult {
  text: string;
  confidence: number;
}

@Injectable({ providedIn: 'root' })
export class OcrService {
  private readonly zone = inject(NgZone);
  private worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  private workerLang = '';

  async recognize(
    image: string,
    lang: string,
    onProgress?: (progress: OcrProgress) => void
  ): Promise<OcrResult> {
    const worker = await this.getWorker(lang, onProgress);
    const result = await worker.recognize(image);
    return {
      text: (result.data.text ?? '').trim(),
      confidence: result.data.confidence ?? 0,
    };
  }

  async terminate(): Promise<void> {
    if (!this.worker) return;
    try {
      await this.worker.terminate();
    } catch {
      // Worker might already be gone – nothing to clean up.
    }
    this.worker = null;
    this.workerLang = '';
  }

  private async getWorker(
    lang: string,
    onProgress?: (progress: OcrProgress) => void
  ): Promise<Awaited<ReturnType<typeof createWorker>>> {
    if (this.worker && this.workerLang === lang) {
      return this.worker;
    }

    await this.terminate();

    this.worker = await createWorker(lang, undefined, {
      workerPath: this.assetUrl('tesseract/worker.min.js'),
      corePath: this.assetUrl('tesseract/core'),
      langPath: this.assetUrl('tesseract/lang'),
      logger: (message: { status: string; progress: number }) => {
        this.zone.run(() => {
          onProgress?.({
            status: message.status,
            progress: message.progress ?? 0,
          });
        });
      },
    });
    this.workerLang = lang;

    return this.worker;
  }

  // Resolve bundled OCR assets so no model or engine files are downloaded at runtime.
  private assetUrl(path: string): string {
    return new URL(path, document.baseURI).href;
  }
}
