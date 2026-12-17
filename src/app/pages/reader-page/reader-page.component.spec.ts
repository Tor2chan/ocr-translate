import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { ReaderPageComponent } from './reader-page.component';

describe('ReaderPageComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [ReaderPageComponent],
      providers: [provideRouter([]), provideHttpClient()],
    }).compileComponents();
  });

  it('should create and render the header', () => {
    const fixture = TestBed.createComponent(ReaderPageComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ตอนที่ 1');
  });

  it('should open the URL dialog', () => {
    const fixture = TestBed.createComponent(ReaderPageComponent);
    fixture.detectChanges();
    fixture.componentInstance.openUrlDialog();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#manga-url')).toBeTruthy();
  });

  it('should load multiple image URLs', async () => {
    const fixture = TestBed.createComponent(ReaderPageComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.urlInput = 'https://example.com/a.jpg\nhttps://example.com/b.png';
    await component.loadMangaFromUrl();
    fixture.detectChanges();
    expect(component.mangaFromUrl?.kind).toBe('image');
    expect(component.totalPages).toBe(2);
  });
});
