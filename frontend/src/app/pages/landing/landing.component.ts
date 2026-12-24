import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-landing',
  imports: [RouterLink],
  template: `
    <div class="wrap">
      <main class="hero">
        <h1>Meet in <em>orbit.<i aria-hidden="true"></i></em></h1>
        <div class="intro">
          <p>Private video calls and live broadcasts.<br>One link brings everyone together.</p>
          <div class="actions">
            <a class="pill blue" routerLink="/app">Get started <span>↗</span></a>
            <a class="textlink" routerLink="/app" fragment="join">Join with a code</a>
          </div>
        </div>
      </main>
      <div class="strip"><a href="#explore">↓ &nbsp; How it works</a><span>01 / 02</span></div>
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
