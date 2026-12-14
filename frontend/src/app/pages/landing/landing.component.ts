import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OrbitComponent } from '../../orbit.component';

@Component({
  selector: 'app-landing',
  imports: [RouterLink, OrbitComponent],
  template: `
    <div class="wrap">
      <header class="bar">
        <a class="brand" routerLink="/" aria-label="Astro Meet home"><i></i>astro meet</a>
        <nav><a href="#explore">How it works</a><a routerLink="/broadcasts">Broadcasts</a></nav>
        <a routerLink="/app" class="pill ink">Open app <span>↗</span></a>
      </header>
      <main class="hero">
        <section>
          <small><i class="dot"></i> Video calls & live broadcasts</small>
          <h1>Meet in<br><em>orbit.</em></h1>
          <p>Private video calls and public broadcasts.<br>One link brings everyone together.</p>
          <div class="actions">
            <a class="pill blue" routerLink="/app">Get started <span>↗</span></a>
            <a class="textlink" routerLink="/app" fragment="join">Join with a code</a>
          </div>
        </section>
        <div class="sculpture" aria-hidden="true">
          <astro-orbit/>
          <div class="ellipse"></div><b class="spark"></b><b class="spark mini"></b>
        </div>
      </main>
      <div class="strip"><a href="#explore">↓ &nbsp; Scroll to explore</a><span>01 / 02</span><span>Fig. 01 &nbsp; — &nbsp; The orbital knot</span></div>
    </div>
    <section id="explore">
      <div class="wrap">
        <small>02 / 02 &nbsp; How it works</small>
        <h2>Choose your <em>orbit.</em></h2>
        <a routerLink="/app"><span>Private calls</span><p>Sign in, start a call and share the room code with your guests.</p><b>↗</b></a>
        <a routerLink="/broadcasts"><span>Live broadcasts</span><p>Go live from your dashboard or tune in without an account.</p><b>↗</b></a>
        <footer><a class="brand" routerLink="/" aria-label="Astro Meet home"><i></i>astro meet</a><a href="#">Back to top ↑</a></footer>
      </div>
    </section>
  `
})
export class LandingComponent {}
