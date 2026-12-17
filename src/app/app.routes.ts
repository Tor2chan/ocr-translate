import { Routes } from '@angular/router';
import { ReaderPageComponent } from './pages/reader-page/reader-page.component';
import { SnippetToolComponent } from './pages/snippet-tool/snippet-tool.component';

export const routes: Routes = [
  {
    path: 'snippet',
    component: SnippetToolComponent,
    title: 'Snippet Translator',
  },
  {
    path: 'reader',
    component: ReaderPageComponent,
    title: 'อ่านมังฮวา',
  },
  {
    path: 'reader/:chapterId',
    component: ReaderPageComponent,
    title: 'อ่านมังฮวา',
  },
  {
    path: '',
    redirectTo: 'snippet',
    pathMatch: 'full',
  },
  {
    path: '**',
    redirectTo: 'snippet',
  },
];
