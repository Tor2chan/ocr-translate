import { Component, ElementRef, Input, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { MangaViewerComponent } from '../../components/manga-viewer/manga-viewer.component';
import { TranslationToolComponent } from '../../components/translation-tool/translation-tool.component';
import { ChapterService } from '../../services/chapter.service';

interface UrlManga {
  id: string;
  kind: 'image' | 'iframe';
  title: string;
  pages: string[];
  sourceUrl: string;
}

@Component({
  selector: 'app-reader-page',
  standalone: true,
  imports: [CommonModule, FormsModule, MangaViewerComponent, TranslationToolComponent],
  templateUrl: './reader-page.component.html',
  styleUrls: ['./reader-page.component.scss'],
})
export class ReaderPageComponent implements OnInit {
  @Input() chapterId?: string;
  @Input() startPage = 1;

  @ViewChild('urlField') urlField?: ElementRef<HTMLTextAreaElement>;

  currentChapter: any = this.getSampleChapter();
  chapters: any[] = [];
  currentPageIndex = 0;
  readingProgress: any;

  showUrlDialog = false;
  urlInput = '';
  urlError = '';
  isResolvingUrl = false;
  mangaFromUrl: UrlManga | null = null;
  safeUrl: SafeResourceUrl | null = null;

  constructor(
    public chapterSvc: ChapterService,
    private sanitizer: DomSanitizer
  ) {}

  ngOnInit(): void {
    this.chapters = this.chapterSvc.loadChapters();
    this.currentChapter =
      (this.chapterId ? this.chapterSvc.getChapter(this.chapterId) : null) ||
      this.chapters[0] ||
      this.getSampleChapter();

    const saved = this.chapterSvc.getProgress(this.currentChapter.id);
    this.currentPageIndex = saved?.pageIndex ?? Math.max((this.startPage || 1) - 1, 0);
    this.clampPageIndex();
  }

  getSampleChapter(): any {
    return {
      id: 'chapter-1',
      title: 'ตัวอย่างตอน',
      number: 1,
      pages: [],
      language: 'ja',
    };
  }

  get currentPage(): number {
    return this.currentPageIndex + 1;
  }

  get totalPages(): number {
    return this.activePages.length || 1;
  }

  get activePages(): string[] {
    if (this.mangaFromUrl?.pages?.length) return this.mangaFromUrl.pages;
    return this.currentChapter?.pages ?? [];
  }

  get isIframe(): boolean {
    return this.mangaFromUrl?.kind === 'iframe';
  }

  get currentPageUrl(): string {
    return this.activePages[this.currentPageIndex] ?? '';
  }

  private clampPageIndex(): void {
    const max = this.totalPages - 1;
    if (this.currentPageIndex > max) this.currentPageIndex = max;
    if (this.currentPageIndex < 0) this.currentPageIndex = 0;
  }

  loadPage(pageIndex: number): void {
    if (pageIndex < 0 || pageIndex >= this.totalPages) return;

    this.currentPageIndex = pageIndex;
    this.readingProgress = {
      chapterId: this.mangaFromUrl?.id || this.currentChapter.id,
      pageIndex,
      timestamp: Date.now(),
    };
    this.chapterSvc.saveProgress(this.readingProgress);
  }

  previousPage(): void {
    this.loadPage(this.currentPageIndex - 1);
  }

  nextPage(): void {
    this.loadPage(this.currentPageIndex + 1);
  }

  canGoPrevious(): boolean {
    return this.currentPageIndex > 0;
  }

  canGoNext(): boolean {
    return this.currentPageIndex < this.totalPages - 1;
  }

  switchChapter(event: Event): void {
    const id = (event.target as HTMLSelectElement).value;
    const chapter = this.chapterSvc.getChapter(id);
    if (!chapter) return;
    this.currentChapter = chapter;
    this.currentPageIndex = 0;
  }

  onWordSelected(word: string): void {
    console.log('Word selected:', word);
  }

  openUrlDialog(): void {
    this.urlInput = '';
    this.urlError = '';
    this.showUrlDialog = true;
    setTimeout(() => this.urlField?.nativeElement?.focus());
  }

  closeUrlDialog(): void {
    this.showUrlDialog = false;
    this.urlInput = '';
    this.urlError = '';
  }

  clearUrlManga(): void {
    this.mangaFromUrl = null;
    this.safeUrl = null;
    this.currentPageIndex = 0;
  }

  async loadMangaFromUrl(): Promise<void> {
    const raw = this.urlInput.trim();
    if (!raw) {
      this.urlError = 'กรุณากรอก URL ก่อนโหลด';
      return;
    }
    if (this.isResolvingUrl) return;

    const entries = raw
      .split(/[\n,]+/)
      .map((value) => value.trim())
      .filter(Boolean);

    this.isResolvingUrl = true;
    try {
      // URLs without a file extension are tested by actually loading them as an image.
      const checks = await Promise.all(
        entries.map(async (value) => ((await this.canLoadImage(value)) ? value : null))
      );
      const imageUrls = checks.filter((value): value is string => !!value);
      const id = 'url-' + Date.now();

      if (imageUrls.length) {
        this.mangaFromUrl = {
          id,
          kind: 'image',
          title: `มังฮวาจาก URL (${imageUrls.length} หน้า)`,
          pages: imageUrls,
          sourceUrl: imageUrls[0],
        };
        this.safeUrl = null;
      } else {
        const sourceUrl = entries[0];
        this.mangaFromUrl = {
          id,
          kind: 'iframe',
          title: sourceUrl,
          pages: [],
          sourceUrl,
        };
        this.safeUrl = this.sanitizer.bypassSecurityTrustResourceUrl(sourceUrl);
      }

      this.currentPageIndex = 0;
      this.closeUrlDialog();
    } finally {
      this.isResolvingUrl = false;
    }
  }

  private canLoadImage(url: string): Promise<boolean> {
    if (this.isImageUrl(url)) return Promise.resolve(true);

    return new Promise<boolean>((resolve) => {
      const image = new Image();
      const timer = setTimeout(() => {
        image.src = '';
        resolve(false);
      }, 10000);

      image.onload = () => {
        clearTimeout(timer);
        resolve(true);
      };
      image.onerror = () => {
        clearTimeout(timer);
        resolve(false);
      };
      image.src = url;
    });
  }

  private isImageUrl(url: string): boolean {
    if (/^data:image\//i.test(url)) return true;
    return /\.(png|jpe?g|gif|webp|avif|bmp|svg)([?#].*)?$/i.test(url);
  }
}
