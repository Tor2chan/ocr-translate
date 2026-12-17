import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export interface TranslationLanguages {
  source: string;
  target: string;
}

export interface TranslationResult {
  original: string;
  translated: string;
  confidence?: number;
}

interface MyMemoryResponse {
  responseData?: { translatedText?: string };
  responseStatus?: number;
}

@Injectable({ providedIn: 'root' })
export class TranslationBaseService {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, string>();

  translationLanguages: TranslationLanguages = {
    source: 'ja',
    target: 'th',
  };

  // Dictionary for common manga terms
  private mangaDictionary: Record<string, string> = {
    'protagonist': 'ตัวเอก',
    'antagonist': '反派',
    'sword': 'ดาบ',
    'magic': 'เวทมนตร์',
    'school': 'โรงเรียน',
    'love': 'รัก',
    'friend': 'เพื่อน',
    'battle': 'การต่อสู้',
    'power': 'พลัง',
    'ability': 'ความสามารถ',
  };

  async translateText(
    text: string,
    pair: TranslationLanguages = this.translationLanguages
  ): Promise<string> {
    const trimmed = text.trim();
    if (!trimmed) return text;

    // Try dictionary lookup first
    const dictionaryHit = this.lookupDictionary(trimmed);
    if (dictionaryHit) return dictionaryHit;

    const normalized = this.normalizeText(trimmed);
    if (pair.source === pair.target) return normalized;

    const cacheKey = `${pair.source}|${pair.target}|${normalized}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const translated =
      (await this.translateWithGoogle(normalized, pair)) ??
      (await this.translateWithMyMemory(normalized, pair));

    if (!translated) {
      return `ไม่สามารถแปลอัตโนมัติได้ในขณะนี้ – ข้อความต้นฉบับ: ${text}`;
    }

    this.cache.set(cacheKey, translated);
    return translated;
  }

  async translateWord(word: string): Promise<string> {
    const trimmed = word.trim();
    if (!trimmed) return word;

    const dictionaryHit = this.lookupDictionary(trimmed);
    if (dictionaryHit) return dictionaryHit;

    const source = this.resolveSourceLanguage(trimmed, this.translationLanguages.source);
    return this.translateText(trimmed, { source, target: this.translationLanguages.target });
  }

  // Pick the most likely source language from the text content.
  resolveSourceLanguage(text: string, preferred: string): string {
    const latin = (text.match(/[A-Za-z]/g) ?? []).length;
    const cjk = (text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) ?? []).length;

    if (cjk > 0) {
      return preferred === 'auto' ? 'ja' : preferred;
    }
    if (latin > 0) {
      return 'en';
    }
    return preferred;
  }

  // Clean up OCR output: merge broken lines, collapse noise and repeated spaces.
  normalizeText(text: string): string {
    const cleaned = text
      .replace(/\r\n?/g, '\n')
      .replace(/[|_~`^]+/g, ' ')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const merged: string[] = [];
    for (const line of cleaned) {
      const previous = merged[merged.length - 1];
      if (!previous) {
        merged.push(line);
        continue;
      }

      const previousEndsCjk = /[\u3000-\u9fff\uff00-\uffef]$/.test(previous);
      const lineStartsCjk = /^[\u3000-\u9fff\uff00-\uffef]/.test(line);
      merged[merged.length - 1] = previousEndsCjk && lineStartsCjk
        ? previous + line
        : `${previous} ${line}`;
    }

    return merged.join(' ').replace(/\s{2,}/g, ' ').trim();
  }

  // Get reading difficulty for a word
  getDifficulty(word: string): 'easy' | 'medium' | 'hard' {
    const commonWords = ['the', 'and', 'to', 'of', 'in', ''];
    if (commonWords.includes(word.toLowerCase())) return 'easy';
    if (word.length > 8) return 'hard';
    return 'medium';
  }

  private lookupDictionary(text: string): string | null {
    return this.mangaDictionary[text.toLowerCase()] ?? null;
  }

  private async translateWithGoogle(
    text: string,
    pair: TranslationLanguages
  ): Promise<string | null> {
    try {
      const params = new HttpParams()
        .set('client', 'gtx')
        .set('sl', pair.source)
        .set('tl', pair.target)
        .set('dt', 't')
        .set('q', text);

      const response = await firstValueFrom(
        this.http.get<unknown>('https://translate.googleapis.com/translate_a/single', { params })
      );

      if (!Array.isArray(response) || !Array.isArray(response[0])) return null;

      const translated = (response[0] as unknown[][])
        .map((segment) => (Array.isArray(segment) ? segment[0] : ''))
        .filter((part): part is string => typeof part === 'string')
        .join('')
        .trim();

      return translated || null;
    } catch {
      return null;
    }
  }

  private async translateWithMyMemory(
    text: string,
    pair: TranslationLanguages
  ): Promise<string | null> {
    try {
      const params = new HttpParams()
        .set('q', text)
        .set('langpair', `${pair.source}|${pair.target}`);

      const response = await firstValueFrom(
        this.http.get<MyMemoryResponse>('https://api.mymemory.translated.net/get', { params })
      );

      const translated = response?.responseData?.translatedText?.trim();
      if (!translated || /MYMEMORY WARNING|PLEASE SELECT TWO DISTINCT/i.test(translated)) {
        return null;
      }
      return translated;
    } catch {
      return null;
    }
  }
}
