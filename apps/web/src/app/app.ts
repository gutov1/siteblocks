import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** Корневой компонент: на место <router-outlet> роутер подставляет текущую страницу. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class App {}
