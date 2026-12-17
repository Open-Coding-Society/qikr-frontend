---
title: Calendar
permalink: /calendar
tailwind: true
layout: opencsplus
active_tab: calendar
---
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/fullcalendar@5.11.0/main.min.css">

<div class="ocs__calendar-v2-page" id="calendar-page">
    <!-- Two views: the main calendar for everyone; the personal one appears once signed in (js/CalendarViews.js). -->
    <div class="ocs__links ocs__popover-anchor calendar-bar">
        <div class="ocs__calendar-v2-tabs calendar-views" role="group" aria-label="Calendar">
            <button type="button" class="ocs__calendar-v2-tab-btn active" data-calendar-view="main" aria-pressed="true">Main calendar</button>
            <button type="button" class="ocs__calendar-v2-tab-btn" data-calendar-view="personal" aria-pressed="false" hidden>Personal calendar</button>
        </div>
        <details class="ocs__popover calendar-filter" id="calendar-filter">
            <summary class="ocs__btn small">
                <i class="fa-solid fa-sliders" aria-hidden="true"></i> Filter
                <strong class="ocs__badge" id="calendar-filter-count" hidden></strong>
                <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
            </summary>
            <form class="ocs__popover-panel" id="calendar-filter-form" role="group" aria-label="Filter the calendar">
                <input class="ocs__input" type="search" name="query" aria-label="Search the calendar" placeholder="Search events, issues or breaks">
                <div class="ocs__stack ocs__popover-body">
                    <fieldset class="calendar-filter-group calendar-filter-pair">
                        <legend class="ocs__label">What to show</legend>
                        <div class="ocs__field">
                            <label class="ocs__label" for="calendar-filter-source">Source</label>
                            <select class="ocs__input" id="calendar-filter-source" name="source">
                                <option value="all">All sources</option>
                                <option value="events">Events</option>
                                <option value="cs-pathway">CS Pathway (game tasks)</option>
                                <option value="issues">Issues</option>
                                <option value="breaks">Breaks</option>
                            </select>
                        </div>
                        <div class="ocs__field">
                            <label class="ocs__label" for="calendar-filter-type">Type</label>
                            <select class="ocs__input" id="calendar-filter-type" name="type">
                                <option value="">All types</option>
                                <option value="event">Event</option>
                                <option value="appointment">Appointment</option>
                                <option value="issue">Issue</option>
                                <option value="break">Break</option>
                            </select>
                        </div>
                    </fieldset>
                    <fieldset class="calendar-filter-group">
                        <legend class="ocs__label">Course or group</legend>
                        <div class="ocs__field">
                            <label class="ocs__label" for="calendar-filter-group">Group</label>
                            <select class="ocs__input" id="calendar-filter-group" name="group">
                                <option value="">All groups</option>
                                <option value="cs pathway">CS Pathway</option>
                            </select>
                        </div>
                    </fieldset>
                    <fieldset class="calendar-filter-group calendar-filter-dates">
                        <legend class="ocs__label">Dates</legend>
                        <div class="ocs__field">
                            <label class="ocs__label" for="calendar-filter-start">From</label>
                            <input class="ocs__input" id="calendar-filter-start" name="start" type="date">
                        </div>
                        <div class="ocs__field">
                            <label class="ocs__label" for="calendar-filter-end">To</label>
                            <input class="ocs__input" id="calendar-filter-end" name="end" type="date">
                        </div>
                    </fieldset>
                </div>
                <div class="ocs__popover-foot">
                    <button type="reset" class="ocs__btn small">Clear filters</button>
                    <button type="button" class="ocs__btn small accent fill" data-filter-done>Done</button>
                </div>
            </form>
        </details>
    </div>
    <p class="ocs__text calendar-status" id="calendar-status" role="status">Showing the main calendar.</p>
    <div id="calendar" class="calendar-stage"></div>

    <dialog class="ocs__modal-card" id="calendar-event" aria-labelledby="calendar-event-title" aria-describedby="calendar-event-description">
        <h2 class="calendar-event-title" id="calendar-event-title"></h2>
        <p class="ocs__text" id="calendar-event-when"></p>
        <div class="ocs__text calendar-event-description" id="calendar-event-description"></div>
        <p class="ocs__text" id="calendar-event-doc" hidden>Linked doc: <a href="#"></a></p>
        <div class="ocs__modal-actions">
            <button type="button" class="ocs__btn" data-close autofocus>Close</button>
        </div>
    </dialog>
</div>

<!-- School holidays, from _data/school_calendar.yml -->
<script type="application/json" id="calendar-school-weeks">{{ site.data.school_calendar.weeks | jsonify }}</script>
<script src="https://cdn.jsdelivr.net/npm/fullcalendar@5.11.0/main.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/dompurify@3.1.6/dist/purify.min.js"></script>
<script type="module">
    import { javaURI, fetchOptions } from '{{site.baseurl}}/assets/js/api/config.js';
    import { startCalendarPage } from '{{site.baseurl}}/assets/js/projects/calendar/CalendarViews.js';
    startCalendarPage(document.getElementById('calendar-page'), { javaURI, fetchOptions, loginUrl: '{{site.baseurl}}/login' });
</script>
