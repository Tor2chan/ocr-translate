import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TranslationService } from './translation.service';

describe('TranslationService', () => {
  let service: TranslationService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TranslationService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('should translate known manga terms from the dictionary', async () => {
    expect(await service.translateWord('sword')).toBe('ดาบ');
  });

  it('should translate text through the online translation API', async () => {
    const promise = service.translateText('こんにちは', { source: 'ja', target: 'th' });

    const request = httpMock.expectOne((req) => req.url.includes('translate.googleapis.com'));
    expect(request.request.params.get('sl')).toBe('ja');
    expect(request.request.params.get('tl')).toBe('th');
    request.flush([[['สวัสดี', 'こんにちは', null, null, 10]], null, 'ja']);

    await expectAsync(promise).toBeResolvedTo('สวัสดี');
  });
});
