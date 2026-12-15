---
layout: opencs
title: Home
permalink: /
---

{%- assign q = site.data.qikr -%}
{::nomarkdown}
<div class="ocs__container ocs__stack ocs__stack--wide">

  <section class="ocs__split ocs__band ocs__band--tint" aria-labelledby="qikr-hero-title">
    <div class="ocs__stack">
      <div><span class="ocs__badge">{{ q.hero.badge | escape }}</span></div>
      <h2 id="qikr-hero-title">{{ q.hero.title | escape }}</h2>
      <p class="ocs__lead">{{ q.hero.lead | escape }}</p>
      <div class="ocs__links">
        <a class="ocs__btn accent fill" href="{{ q.links.get_started }}">Get Started</a>
        <a class="ocs__btn accent" href="{{ q.links.contact }}">{{ q.contact.button | escape }}</a>
      </div>
    </div>
    <div class="ocs__image-frame ocs__image-frame--cover">
      <img src="{{ q.hero.image | relative_url }}" alt="{{ q.hero.image_alt | escape }}" width="1200" height="630">
    </div>
  </section>

  <section class="ocs__card" aria-labelledby="qikr-workspace-title">
    <h2 class="ocs__section-title" id="qikr-workspace-title">Workspace</h2>
    <p class="ocs__text">Build, communicate, and organize your work.</p>
    <div class="ocs__hub-grid">
      <a class="ocs__nav-card" href="{{ '/events/' | relative_url }}"><strong class="ocs__nav-card-title">Events</strong><p>Explore upcoming events.</p></a>
      <a class="ocs__nav-card" href="{{ '/calendar' | relative_url }}"><strong class="ocs__nav-card-title">Calendar</strong><p>View and manage events.</p></a>
      <a class="ocs__nav-card" href="{{ '/dm' | relative_url }}"><strong class="ocs__nav-card-title">Messages</strong><p>Chat with your groups.</p></a>
      <a class="ocs__nav-card" href="{{ '/topics/' | relative_url }}"><strong class="ocs__nav-card-title">Topics</strong><p>Explore shared documents.</p></a>
      <a class="ocs__nav-card" href="{{ '/gamebuilder/v2/' | relative_url }}"><strong class="ocs__nav-card-title">GameBuilder</strong><p>Build a game.</p></a>
      <a class="ocs__nav-card" href="{{ '/ui-builder/' | relative_url }}"><strong class="ocs__nav-card-title">UI Builder</strong><p>Design a page.</p></a>
      <a class="ocs__nav-card" href="{{ '/gamify' | relative_url }}"><strong class="ocs__nav-card-title">Gamify</strong><p>Explore game development.</p></a>
      <a class="ocs__nav-card" href="{{ '/scraper/' | relative_url }}"><strong class="ocs__nav-card-title">Scraper</strong><p>Collect and explore data.</p></a>
    </div>
  </section>

  <section class="ocs__card" aria-labelledby="qikr-roles-title">
    <h2 class="ocs__section-title" id="qikr-roles-title">{{ q.roles.title | escape }}</h2>
    <p class="ocs__text">{{ q.roles.subtitle | escape }}</p>
    <div class="ocs__facts">
      {%- for role in q.roles.items %}
      <article class="ocs__visual">
        <h3 class="ocs__section-title">{{ role.kicker | escape }}</h3>
        <p><strong>{{ role.title | escape }}</strong></p>
        <p>{{ role.text | escape }}</p>
        <div class="ocs__keypoints">
          {%- for point in role.points %}
          <div class="ocs__keypoint"><b class="ocs__check" aria-hidden="true">&#x2713;</b><span>{{ point | escape }}</span></div>
          {%- endfor %}
        </div>
      </article>
      {%- endfor %}
    </div>
  </section>

  <section class="ocs__card ocs__stack" aria-labelledby="qikr-how-title">
    <h2 class="ocs__section-title" id="qikr-how-title">{{ q.how.title | escape }}</h2>
    <p class="ocs__text">{{ q.how.subtitle | escape }}</p>
    <div class="ocs__keypoints">
      {%- for step in q.how.steps %}
      <div class="ocs__keypoint"><b class="ocs__check">{{ forloop.index }}</b><span><strong>{{ step.title | escape }}</strong><small> · {{ step.kicker | escape }}</small><br>{{ step.text | escape }}</span></div>
      {%- endfor %}
    </div>
  </section>

  <section class="ocs__card ocs__stack" aria-labelledby="qikr-privacy-title">
    <h2 class="ocs__section-title" id="qikr-privacy-title">{{ q.privacy.title | escape }}</h2>
    <div class="ocs__stats">
      <div class="ocs__stat"><strong class="ocs__stat-value">{{ q.privacy.stat | escape }}</strong><span class="ocs__stat-label">{{ q.privacy.stat_label | escape }}</span></div>
    </div>
    <p><strong>{{ q.privacy.heading | escape }}</strong></p>
    <p class="ocs__text">{{ q.privacy.text | escape }}</p>
    <p class="ocs__text">{{ q.privacy.note | escape }}</p>
    <div class="ocs__links">
      <a class="ocs__btn small accent" href="{{ q.links.privacy_profile }}">iKeepSafe product profile (PDF)</a>
    </div>
  </section>

  <section class="ocs__card" aria-labelledby="qikr-testimonials-title">
    <h2 class="ocs__section-title" id="qikr-testimonials-title">{{ q.testimonials.title | escape }}</h2>
    <div class="ocs__stack">
      {%- for item in q.testimonials.items %}
      <blockquote class="ocs__callout">
        <p class="ocs__text">“{{ item.quote | escape }}”</p>
        <small><strong>{{ item.name | escape }}</strong><br>{{ item.role | escape }}</small>
      </blockquote>
      {%- endfor %}
    </div>
  </section>

  <section class="ocs__stack ocs__band ocs__band--outline" aria-labelledby="qikr-contact-title">
    <h2 class="ocs__section-title" id="qikr-contact-title">{{ q.contact.kicker | escape }}</h2>
    <p class="ocs__lead"><strong>{{ q.contact.title | escape }}</strong></p>
    <p class="ocs__text">{{ q.contact.text | escape }}</p>
    <div class="ocs__links">
      <a class="ocs__btn accent fill" href="{{ q.links.contact }}">{{ q.contact.button | escape }}</a>
    </div>
  </section>

</div>
{:/}
