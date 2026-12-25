# Zainab Zahra

The portfolio of Zainab Zahra, who paints Mughal miniatures and abstracts:
<https://aethersystem110.github.io/zainab-zahra/>

None of the paintings shown now is hers. They belong to two museums and stay until her own work is photographed.

Everything that changes over time is in the folder `content`:

- `content/works` has one folder for each painting, with the picture `painting.jpg` and a text file, `work.json`.
- `content/site.json` holds the text about her, the contact and the order of the paintings.

All pages, picture sizes and link previews are made from these files. After every change on GitHub the site updates
itself in a few minutes.

## Add a painting

It takes a name, a picture and a few facts.

- The name of its folder becomes its address, so use small letters, digits and single hyphens, for example
  `blue-garden`.
- The picture is a JPG and is called `painting.jpg`. "The picture" says how large it should be.
- The facts are a text file and are called `work.json`:

  ```json
  {
    "title": "Blue garden",
    "kind": "miniature",
    "date": "2026",
    "medium": "Opaque watercolour and gold on paper",
    "size": { "width": 120, "height": 165 },
    "description": "A walled garden at night, seen from above. White flowers grow along the water."
  }
  ```

  Only `title`, `kind` and `date` have to be there. "What the fields mean" explains these and the others.

### On github.com, without installing anything

This needs a GitHub account that may change the repository. Its owner adds others under Settings, Collaborators. A
picture can have up to 25 MB here.

1. Open the folder `content/works` and choose "Add file", then "Create new file". Type `blue-garden/work.json` as the
   name: the slash makes the folder. Paste the facts and press "Commit changes...".
2. Open the new folder and choose "Add file", then "Upload files". Drop `painting.jpg` on the page and commit again.
3. Open `content/site.json` and press the pencil. Write `"blue-garden"` into `order`, with a comma between it and its
   neighbours, and commit. The first name in `order` opens the site.

### On your own computer, to look at it first

1. Install [GitHub Desktop](https://desktop.github.com) and [Node.js](https://nodejs.org), version 22.18 or newer.
2. On the page of this repository press "Code", then "Open with GitHub Desktop". Choose where the files should go and
   press "Clone".
3. Open a terminal in the new folder and type `npm install`. Once is enough.
4. Make the folder `content/works/blue-garden`, put the two files into it and write its name into `order` in
   `content/site.json`.
5. Type `npm run dev` and open the address that appears. Ctrl and C stop it. After a change in `content`, stop it and
   start it again.
6. In GitHub Desktop write a few words into "Summary", press "Commit to main" and then "Push origin".

A browser that cannot draw the painted version shows a plain page with the same paintings and texts, and so does a very
small window, or one with very large text. To see it, add `?plain` to an address.

### If something is wrong

If something in `content` cannot be used, the message names the file and what to correct, and the published site stays
as it was. On your own computer the message appears in the terminal, on GitHub under Actions.

### Replace a painting, or take one away

To put a painting in the place of another one, write its name there in `order` and delete the folder of the other one.
To take one off the site, it is enough to take its name out of `order`.

What the site says about the museums goes by itself with the last of their paintings. Then also delete their lines in
`docs/CREDITS.md` and in this file, and see "Search engines".

### Choose the colours

The site takes the colour of the page, the spots that fill her name and the colours to pick from the painting itself.
To choose others, type `node scripts/suggest.ts blue-garden`. It prints `colours`, `letters` and `pigments` as they are
now. Copy them into `work.json`, before the last bracket and with a comma after the line above them, and change them
there. It also makes the picture `.cache/suggest/blue-garden.jpg`, which shows her name filled with three spots for each
side and the numbers of each spot.

## The picture

- Scan at 1200 ppi (pixels per inch) or more and save a JPG of high quality. Visitors can come closer until brush marks
  fill the window, and her name is filled with enlarged details of the scan.
- An iPhone saves its photos as HEIC, which the site cannot read, not even under the name `painting.jpg`. Export the
  photo as JPG first.
- The longest side needs at least 1200 pixels. Under 2400 it looks soft. The site makes the smaller sizes itself.
- Measure the painting in millimetres and write it into `size`. Measure what the picture shows: a margin that is not in
  the picture does not count.
- GitHub takes files of up to 100 MB, on github.com up to 25 MB.
- In a public repository anybody can download `painting.jpg` at its full size. If that is too much to give away, make
  the file smaller before you add it.

## What the fields mean

`work.json`, one for each painting:

| Field | Meaning |
| --- | --- |
| `title` | The title, up to 80 characters. The fonts have no letters with a line above or a dot below, so write Ragamala, not Rāgamālā. |
| `kind` | `miniature` or `abstract`. When the site has both, visitors can choose to see only one of them. |
| `date` | As it should be read, for example `2026` or `about 1760 to 1765`. |
| `place` | Where it was painted. Can be left out. |
| `medium` | For example `Opaque watercolour, ink and gold on paper`. Can be left out. |
| `size` | Width and height in millimetres. The scale and "Life size" need it. Can be left out. |
| `note` | One or two sentences by her, up to 240 characters. Can be left out. |
| `description` | What can be seen in the painting, in one or two plain sentences. It does not show on the page: programs read it to people who cannot see. Can be left out, but please write it. |
| `detailOf` | The title of the whole painting, when the picture shows only a part of it. If that is the same as `title`, the page just says "Detail". |
| `standIn` | Only for a museum painting: the painter if the museum names one, the museum, its number there, its page and the licence. Without this field the site presents the painting as hers. |
| `crop` | Shows only a part of `painting.jpg`: left, top, right and bottom, each between 0 and 1. |
| `colours` | `page` is the whole page, `name` the line around the painting, `ink` the text. The text has to be easy to read on the page, otherwise the site is not built. Taken from the painting when left out. |
| `letters` | The spots of the painting that fill her name, `left` and `right` of the painting: how far from the left edge and from the top, each between 0 and 1. `zoom` is how much they are enlarged, from 2 to 14. Taken from the painting when left out. |
| `pigments` | Three to six colours of the painting for visitors to pick, each with a plain name. A colour that is almost the colour of the page, or hardly in the painting, is left out. Taken from the painting when left out. |

`content/site.json`, one for the whole site:

| Field | Meaning |
| --- | --- |
| `url` | The address of the site, with a slash at the end. |
| `name`, `nameUrdu` | Her name in both scripts. The large letters are a picture that `scripts/bake-words.mjs` makes. |
| `description` | One sentence for link previews and search engines. |
| `listed` | See "Search engines". |
| `contact` | `email` and `instagram`, for example `"instagram": "name"`. `null` leaves the line out. |
| `about` | The text about her. Each text in quotes is one paragraph. |
| `order` | The folders of the paintings, in the order in which they are shown. |

## Search engines

While `listed` in `content/site.json` is `false`, every page asks search engines to stay away, so that nobody finds
museum paintings under her name. Links that are shared work all the same. When the paintings are her own, write `true`.

## A domain of its own

1. On GitHub, open Settings and then Pages, and write the domain under "Custom domain", for example `www.example.org`.
2. Where the domain was bought, add a CNAME record for `www` that points to `aethersystem110.github.io`. GitHub explains
   [the records](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site),
   also for a domain without `www`.
3. Write the new address into `url` in `content/site.json`, for example `https://www.example.org/`, and commit.

Do the three steps on the same day. In between, the new address shows pages without pictures.

## For whoever works on the code

- `docs/DESIGN.md` says how the site should look and behave, and why.
- `npm test` runs the unit tests, `npm run coverage` also counts what they cover.
- `npm run build` makes the finished site in `dist`, and `npm run preview` shows it.
- `npm run e2e` tests the finished site in Google Chrome, which has to be installed. Run `npm run build` first. These tests
  open some of the museum paintings by name. When one of them is gone, give them another in `tests/e2e`. Only the unit
  tests run before the site is published, and they do not depend on `content`.
- `.github/workflows/deploy.yml` tests, builds and publishes every push to `main`. In the settings of the repository,
  under Pages, the source has to be "GitHub Actions".

## Credits

- The museum paintings are from the Cleveland Museum of Art and The Metropolitan Museum of Art, which give their
  pictures free under CC0. The page of each painting names the museum and the number it has there.
- The fonts are under the SIL Open Font License 1.1, with its text in `public/fonts`: Savate, Copyright 2024 The
  Savate Project Authors, and Anek Latin, Copyright 2021 The Anek Project Authors.
- The large Urdu letters are drawn from Gulzar, Copyright 2021 The Gulzar Project Authors, under the same licence.
