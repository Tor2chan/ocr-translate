import { Injectable } from '@angular/core';
import { TranslationService } from './translation.service';

export interface MangaChapter {
  id: string;
  title: string;
  number: number;
  pages: string[]; // Page identifiers or URLs
  language: 'ja' | 'th' | 'en';
  description?: string;
}

export interface ReadingProgress {
  chapterId: string;
  pageIndex: number;
  timestamp: number;
}

@Injectable({ providedIn: 'root' })
export class ChapterService {
  private readonly STORAGE_KEY = 'manga-reader-chapters';
  private readonly PROGRESS_KEY = 'manga-reader-progress';

  constructor(public translationSvc: TranslationService) {}

  // Load chapters from localStorage or API
  loadChapters(): MangaChapter[] {
    const stored = localStorage.getItem(this.STORAGE_KEY);
    if (stored) {
      try {
        return JSON.parse(stored) as MangaChapter[];
      } catch {
        localStorage.removeItem(this.STORAGE_KEY);
      }
    }
    return this.getDefaultChapters();
  }

  // Save chapters to localStorage
  saveChapters(chapters: MangaChapter[]): void {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(chapters));
  }

  // Save reading progress for a chapter (kept separately so chapter pages are never overwritten)
  saveProgress(progress: ReadingProgress): void {
    const map = this.readProgressMap();
    map[progress.chapterId] = progress;
    localStorage.setItem(this.PROGRESS_KEY, JSON.stringify(map));
  }

  // Get saved progress
  getProgress(chapterId: string): ReadingProgress | null {
    return this.readProgressMap()[chapterId] ?? null;
  }

  private readProgressMap(): Record<string, ReadingProgress> {
    const stored = localStorage.getItem(this.PROGRESS_KEY);
    if (!stored) return {};
    try {
      return JSON.parse(stored) as Record<string, ReadingProgress>;
    } catch {
      localStorage.removeItem(this.PROGRESS_KEY);
      return {};
    }
  }

  // Translate a chapter's text
  async translateChapterText(chapterId: string, text: string): Promise<string> {
    return this.translationSvc.translateText(text);
  }

  // Get chapter by ID
  getChapter(chapterId: string): MangaChapter | null {
    const chapters = this.loadChapters();
    return chapters.find((c) => c.id === chapterId) || null;
  }

  // Default demo chapters with generated placeholder pages
  private getDefaultChapters(): MangaChapter[] {
    return [
      {
        id: 'chapter-1',
        title: 'ตอนที่ 1: เริ่มต้น',
        number: 1,
        pages: [
          this.samplePage(1, 1, 3),
          this.samplePage(1, 2, 3),
          this.samplePage(1, 3, 3),
        ],
        language: 'ja',
      },
      {
        id: 'chapter-2',
        title: 'ตอนที่ 2: ความผจญภัย',
        number: 2,
        pages: [this.samplePage(2, 1, 2), this.samplePage(2, 2, 2)],
        language: 'ja',
      },
    ];
  }

  // Generate an SVG placeholder page as a data URL so the viewer always has something to show
  private samplePage(chapter: number, page: number, total: number): string {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1120" viewBox="0 0 800 1120">
  <rect width="800" height="1120" fill="#f1f5f9"/>
  <rect x="28" y="28" width="744" height="1064" fill="#ffffff" stroke="#0f172a" stroke-width="6"/>
  <rect x="64" y="64" width="320" height="300" fill="#e2e8f0" stroke="#0f172a" stroke-width="4"/>
  <rect x="416" y="64" width="320" height="300" fill="#e2e8f0" stroke="#0f172a" stroke-width="4"/>
  <rect x="64" y="396" width="672" height="360" fill="#e2e8f0" stroke="#0f172a" stroke-width="4"/>
  <rect x="64" y="788" width="320" height="260" fill="#e2e8f0" stroke="#0f172a" stroke-width="4"/>
  <rect x="416" y="788" width="320" height="260" fill="#e2e8f0" stroke="#0f172a" stroke-width="4"/>
  <circle cx="224" cy="214" r="90" fill="#cbd5e1"/>
  <circle cx="576" cy="214" r="90" fill="#cbd5e1"/>
  <path d="M140 470 q160 -90 320 0 t320 0" fill="none" stroke="#cbd5e1" stroke-width="8"/>
  <ellipse cx="400" cy="560" rx="120" ry="70" fill="#ffffff" stroke="#0f172a" stroke-width="4"/>
  <text x="400" y="555" font-family="sans-serif" font-size="30" text-anchor="middle" fill="#0f172a">こんにちは！</text>
  <text x="400" y="595" font-family="sans-serif" font-size="18" text-anchor="middle" fill="#475569">Chapter ${chapter} · Page ${page}/${total}</text>
  <text x="400" y="1080" font-family="sans-serif" font-size="16" text-anchor="middle" fill="#94a3b8">MangaReader demo page</text>
</svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
}
