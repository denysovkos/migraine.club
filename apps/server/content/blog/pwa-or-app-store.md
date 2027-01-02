---
title: "Web app or app store: what it means for a health diary"
date: 2027-03-16
description: How an installed web app differs from a store app when it comes to updates, offline use, notifications and permissions, and what to check in a diary.
---

You're in a dark room, the pain is rising and the phone has no signal. At that moment it matters little how an app was installed. It matters whether your entry is saved.

Some health diaries come from an app store. Others are web apps you add to your home screen from the browser. Ours is the second kind, so we'll cover its limits as well.

## What is an installed web app?

The technical name is progressive web app, or PWA. Mozilla's developer documentation describes it as [an app built with web technologies](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/What_is_a_progressive_web_app) that feels like one made for a specific device. It gets its own icon and can open without the browser's address bar.

Underneath, it's still a website, and a browser engine runs it. The same documentation notes that a PWA can also be distributed through an app store. So the two groups overlap.

## How do you install one?

On an iPhone or iPad, you use "Add to Home Screen" in the share menu. Since iOS 16.4, [browsers other than Safari can support this too](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing). On Android, the install command sits in the browser menu. Our [install guide](/install) shows the steps for each device.

One detail catches people out. An installed web app belongs to the browser that installed it. Install the same app from two browsers and you get two separate apps that don't share data on the device. If you sign in to an account, entries saved on the server show up in both.

## Does it work offline?

It can, if the developers built it that way. A PWA uses a service worker, a script that [can answer requests when there's no connection](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation). It serves pages and data that were stored earlier. An app that was never opened online has nothing stored yet.

Store apps vary in the same way. Some work fully offline, and some show an empty screen without a connection. The label tells you nothing here. A test does: switch on flight mode, log an entry, then reconnect and see if it's still there.

## What happens to entries stored in the browser?

This is the limit to know about. By default, data that websites keep in a browser is stored as "best effort". A browser can [remove it when the device runs low on space](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).

Safari has an extra rule when cross-site tracking prevention is on. It deletes data a site's scripts stored if you haven't interacted with the site in the last seven days of browser use.

For a diary, that leads to one question. Are entries also saved to an account, or do they live only in the browser? If they live only there, a regular export is your backup. The same question fits a store app that keeps everything on the phone.

## How do updates arrive?

A store app is updated through the store. A web app updates from its own site. Browsers look for a new version of the service worker, and the [W3C specification](https://www.w3.org/TR/service-workers/) treats a check older than 24 hours as out of date.

In practice, a fix can reach you without a store review or a download. The other side is that no store has looked at the change before you get it. In both cases you rely on the people who make the app.

## What about notifications and permissions?

Reminders need your permission in either kind of app. For web apps, the [W3C Push API](https://www.w3.org/TR/push-api/) requires express permission from the user. It also says the content of a push message is encrypted.

The push service still sees some details, called metadata. These include the timing, frequency and size of messages. That's one reason a reminder text should say little about your health.

Location, camera and microphone also need your permission. A diary that asks for weather data may want a location. You can ask yourself whether the feature is worth it, and whether a city name would do.

## Which one is better for a diary?

Neither type is better by itself. These checks work for both:

- Does an entry made in flight mode survive?
- Is there a copy outside the phone?
- Can you export everything in a format another tool can open?
- Which permissions does it ask for, and can you say no?
- Does the privacy policy say where data is stored?

The last one has a post of its own: [where your migraine diary goes](/blog/migraine-diary-privacy).

Migraine Club is a web app that saves entries to your account and works offline after you've opened it online once. You won't find it by searching a store, and adding it takes a few more taps. In return, there's one version for phone and computer.

What made you keep or drop a diary app: the install, the reminders or something else? Tell us on [r/MigraineClub](https://www.reddit.com/r/MigraineClub/).

## Sources

- MDN contributors. (n.d.). What is a progressive web app? MDN Web Docs. [developer.mozilla.org](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/What_is_a_progressive_web_app)
- MDN contributors. (n.d.). Offline and background operation. MDN Web Docs. [developer.mozilla.org](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation)
- MDN contributors. (n.d.). Browser web app installation concepts. MDN Web Docs. [developer.mozilla.org](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing)
- MDN contributors. (n.d.). Storage quotas and eviction criteria. MDN Web Docs. [developer.mozilla.org](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
- World Wide Web Consortium. (n.d.). Service Workers. W3C. [w3.org](https://www.w3.org/TR/service-workers/)
- World Wide Web Consortium. (n.d.). Push API. W3C. [w3.org](https://www.w3.org/TR/push-api/)
