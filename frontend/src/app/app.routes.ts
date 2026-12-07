import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./pages/landing/landing.component').then(
        (m) => m.LandingComponent,
      ),
  },
  {
    path: '',
    loadComponent: () =>
      import('./layout/shell.component').then((m) => m.ShellComponent),
    children: [
      {
        path: 'app',
        loadComponent: () =>
          import('./pages/home.component').then((m) => m.HomeComponent),
      },
      {
        path: 'broadcasts',
        loadComponent: () =>
          import('./pages/broadcasts.component').then(
            (m) => m.BroadcastsComponent,
          ),
      },
      {
        path: 'room/:code',
        loadComponent: () =>
          import('./pages/room.component').then((m) => m.RoomComponent),
      },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
