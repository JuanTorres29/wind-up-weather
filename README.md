# Wind-Up Weather

Pick a place and a day since 1940. The weather of those 24 hours becomes a paper strip for a hand-cranked music box. Turn the crank on the page, or print the strip, punch it and turn a real one.

**[wind-up-weather.amplify.app](https://wind-up-weather.amplify.app)**

![The page: a paper strip with holes lies on the sky of that day and passes under a steel comb, turned by a crank with a red knob](docs/page.png)

## What you hear

A day is a waltz. Twenty-four hours are eight bars of three beats, and one turn of the crank is three hours. The strip is also a chart: every hole can be read back.

| Weather | On the strip | Rule |
| --- | --- | --- |
| Temperature | The melody, in the middle | One tooth is 1 °C, or as many degrees as the day needs. No note is more than one tooth away from the thermometer. |
| Wind | The left hand, at the bottom | Beaufort's words: rustling leaves, moving branches and swaying trees each add notes. |
| Clouds | The chords | Major under a clear sky, the relative minor under a grey one, and the chord that has the notes of both in between. |
| Rain | The highest teeth | One to six drops in an hour, never quite in time. |
| Snow | The highest teeth | Pairs, right on the beat. |
| Sunrise and sunset | A run of notes | Up when the sun crosses the horizon, down when it leaves. |

The sky behind the paper is painted from the same hours: the height of the sun gives the light, and the record gives the clouds, the rain and the snow. You see it through the holes.

## What makes it hard

A real music box refuses most music.

- **A tooth needs time to come to rest.** Two holes on the same line must be about 8 mm apart or the second one stays silent. The arranger treats this as a hard limit, not a preference: the melody is a shortest path through the teeth that are free, the rain steps back and tries again when an hour leaves no room for the next, and a sunrise gives up a note when the melody needs its place.
- **Paper tears.** Holes keep half a millimetre of paper between them, also across lines.
- **There are no black keys at the bottom.** Everything fits the 15, 20 or 30 teeth that these boxes have.
- **Clocks change.** The archive answers in local time but with today's clock, so Florida in July 1969 comes back an hour off. The app asks for UTC and works out the civil day itself, with the time zone data of the browser.

The tests throw days far rougher than any real one at the arranger (every hour drawn on its own, from −89 to 57 °C, with rain, snow and hurricanes at once) and check that no strip ever breaks a rule.

## On paper

The PDF is drawn at true size for A4 or Letter: the strip in pieces that never cut a hole, a ruler to check the printer, and a short test strip. The test strip plays a scale, to show which way is up, and then one note closer and closer, to find the shortest distance your own box can play. Give that distance to the page and the music is arranged again for it.

There is also an SVG with only the outline and the holes for a cutting machine, a MIDI file and a WAV.

## How it is built

A static site: React, TypeScript and Vite. No server, no database, no account and no key. The day, the place and the words for the strip live in the part of the address after the `#`, which browsers do not send to anybody.

```
src/engine   the arranger, the sun, civil time and the measures of the boxes, without a line of interface
src/audio    the sound of a steel comb, worked out tooth by tooth, and the WAV and MIDI files
src/data     the weather archive, the links and the eight days on the page
src/print    the printed sheets, once as data and then as PDF or on screen
src/ui       the page: strip, comb, crank, sky
tests        the rules above, checked on thousands of invented days
```

No recorded sound is used. A tooth is a bar held at one end, so its overtones lie 6.27 and 17.55 times above the note: that is the glassy ring of a music box. How loud they are and how long they ring were set beside six [recordings of real boxes](https://commons.wikimedia.org/wiki/Category:Audio_files_of_music_boxes) on Wikimedia Commons.

### Run it

```
npm install
npm run dev
npm test
```

`node scripts/examples.ts` downloads the days on the front page again.

### Put it on AWS Amplify

`amplify.jsonc` says what to install, build and serve, so with a recent AWS CLI:

```
aws login
aws amplifygen3 create --name wind-up-weather
aws amplifygen3 deploy
aws amplifygen3 deploy -e production
```

The first deploy goes to a preview address, the second to the public one. It runs on the free Basic plan, which pauses instead of charging, and a build takes about four seconds. Request logs are the one thing here that AWS can bill apart from the plan, past 5 GB a month, so they are off:

```
aws amplifygen3 logs-config edit -e production --access-log-cwl-sampling-rate 0 --firewall-log-cwl-sampling-rate 0
```

### The AWS Amplify skill

This was built with the AWS Amplify skill of the [AWS Agent Toolkit](https://github.com/aws/agent-toolkit-for-aws), installed before the first line of code. [`skills-lock.json`](skills-lock.json) pins the copy that was used, with its commit and its hash. To get the same one:

```
npx skills install
```

Three things here come straight from it: Amplify Gen 3 with `amplify.jsonc` as the only file it needs, a preview address to try every version before the public one, and the warning that this file cannot set response headers. That is why the content security policy is written into the page when it builds, in `vite.config.ts`.

## Limits

- The archive is a reconstruction. It averages over squares some 10 to 25 km wide and can miss a shower on one street or the coldest corner of a valley.
- The measures of the strips come from other people's open-source tools, listed below. Play the test strip on your own box before you punch a whole day.

## Thanks

- [Weather data by Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0), from ERA5. Contains modified Copernicus Climate Change Service information. Neither the European Commission nor ECMWF is responsible for the use made of it here.
- Place names from [GeoNames](https://www.geonames.org/), through Open-Meteo.
- [lamusica](https://github.com/simon-budig/lamusica) by Simon Budig and [punchline](https://github.com/orsinium-labs/punchline) by Orsinium Labs, for the measures of the boxes.
- [Weather Box](https://graphicarts.princeton.edu/2018/12/04/audio-weather/) by Sara Bouchard, who punched twelve months of Central Park weather by hand years ago.
- [National Park](https://github.com/benhoepner/National-Park), the lettering, under the SIL Open Font License.

The code is under the [MIT licence](LICENSE).
