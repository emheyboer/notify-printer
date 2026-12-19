## Introduction
`notify-printer` is a push notification client for receipt printers. Notifications can be sent via both Pushover and a mostly-Pushover-compatible endpoint. 

## Setup
1. install dependencies with `npm install`
2. copy `sample.config.json` to `config.json` and set each variable as needed
3. start the client with `npm run start`
4. send a test notification via [pushover.net](https://pushover.net/), `html/send.html`, or `npm run notify`

## Compatibility Notes
For 3rd-party clients, Pushover does *not* send attachments (e.g. images). To get around this without violating the api restrictions, this client supports the appropriate html tags for attachments. Images should be sent via `<img>`. Other attachments may use `<video>`, `<audio>`, `<embed>`, or `<object>` as appropriate. Please note that these tags are unsupported by and may crash official clients.

The server (defaults to `localhost:1234`) is designed to be drop-in compatible with Pushover.

## Printout
<img height="50%" width="50%" src="images/canvas.webp" />