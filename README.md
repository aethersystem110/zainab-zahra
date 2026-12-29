# Zainab Zahra

The portfolio of Zainab Zahra, who paints Mughal miniatures and abstracts:
<https://aethersystem110.github.io/zainab-zahra/>

It shows twelve of her paintings, all from 2026.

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
    "date": "2026",
    "medium": "gouache on wasli",
    "dimensions": "8.5” x 6.5”",
    "size": { "width": 165, "height": 216 },
    "description": "A walled garden at night, seen from above. White flowers grow along the water."
  }
  ```

  Only `title` and `date` have to be there. "What the fields mean" explains these and the others.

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

### Choose the colours

Every page is wasli with a thin wash of a colour of its painting. When the painting comes to the front, that colour is
thrown over the page strong and wet, and dries to the quiet one. The site takes both from the painting itself, and also
the spots that fill her name and the colours to pick. To choose others, type `node scripts/suggest.ts blue-garden`. It prints `colours`, `letters` and `pigments` as they are
now. Copy them into `work.json`, before the last bracket and with a comma after the line above them, and change them
there. It also makes the picture `.cache/suggest/blue-garden.jpg`, which shows her name filled with three spots for each
side and the numbers of each spot.

## The picture

- Scan at 1200 ppi (pixels per inch) or more and save a JPG of high quality. Visitors can come closer until brush marks
  fill the window, and her name takes its colours from enlarged details of the scan.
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
| `kind` | `miniature` or `abstract`. When the site has both, visitors can choose to see only one of them. Can be left out. |
| `date` | As it should be read, for example `2026` or `about 1760 to 1765`. |
| `place` | Where it was painted. Can be left out. |
| `medium` | For example `Opaque watercolour, ink and gold on paper`. Can be left out. |
| `dimensions` | The size as she writes it, for example `8.5” x 6.5”`. It is shown instead of the millimetres. Can be left out. |
| `size` | Width and height in millimetres of what the picture shows. The scale and "Life size" need it. Can be left out. |
| `note` | One or two sentences by her, up to 240 characters. Can be left out. |
| `description` | What can be seen in the painting, in one or two plain sentences. It does not show on the page: programs read it to people who cannot see. Can be left out, but please write it. |
| `detailOf` | The title of the whole painting, when the picture shows only a part of it. If that is the same as `title`, the page just says "Detail". |
| `standIn` | Only for a museum painting: the painter if the museum names one, the museum, its number there, its page and the licence. Without this field the site presents the painting as hers. |
| `crop` | Shows only a part of `painting.jpg`: left, top, right and bottom, each between 0 and 1. |
| `colours` | `page` is the whole page, light and quiet. `paint` is the stronger colour it is thrown in, and can be left out. `name` is the line around the painting, `ink` the text. The text has to be easy to read on the page, otherwise the site is not built. Taken from the painting when left out. |
| `letters` | The spots of the painting that fill her name, `left` for the word on the left and `right` for the other: how far from the left edge and from the top, each between 0 and 1. Her letters are thin, so a spot of one dark colour is best. `zoom` is how much they are enlarged, from 2 to 14. Taken from the painting when left out. |
| `pigments` | Three to six colours of the painting for visitors to pick, each with a plain name. A colour that is almost the colour of the page, or hardly in the painting, is left out. Taken from the painting when left out. |

`content/site.json`, one for the whole site:

| Field | Meaning |
| --- | --- |
| `url` | The address of the site, with a slash at the end. |
| `name`, `nameUrdu` | Her name in both scripts. The letters at the upper right are a picture that `scripts/bake-words.mjs` makes. |
| `description` | One sentence for link previews and search engines. |
| `listed` | See "Search engines". |
| `contact` | `email` and `instagram`, for example `"instagram": "name"`. `null` leaves the line out. |
| `about` | The text about her. Each text in quotes is one paragraph. |
| `order` | The folders of the paintings, in the order in which they are shown. |

## Search engines

While `listed` in `content/site.json` is `false`, every page asks search engines to stay away. Links that are shared
work all the same. Write `true` when the site may be found under her name.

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
- `npm run e2e` tests the finished site in Google Chrome, which has to be installed. Run `npm run build` first. With
  `E2E_GPU=1` in front, a graphics card does the drawing, which is much faster. These tests open some of the paintings by
  name. When one of them is gone, give them another in `tests/e2e`. Only the unit tests run before the site is published,
  and they do not depend on `content`.
- Her name is a picture: `scripts/make-name-font.py` makes its Latin letters and `scripts/bake-words.mjs` draws the words
  in both scripts. `scripts/bake-paper.ts` makes the paper behind the plain page.
- `.github/workflows/deploy.yml` tests, builds and publishes every push to `main`. In the settings of the repository,
  under Pages, the source has to be "GitHub Actions".

## Credits

- The paintings are by Zainab Zahra, and so are the rights to them. See `docs/CREDITS.md`.
- The fonts are under the SIL Open Font License 1.1, with its text in `public/fonts`: Savate, Copyright 2024 The
  Savate Project Authors, and Anek Latin, Copyright 2021 The Anek Project Authors.
- The Latin letters of her name are those of Ortica Light by Benedetta Bovani, Copyright 2021 Benedetta Bovani and
  Collletttivo, with another dot on the i. The Urdu letters are drawn from Noto Nastaliq Urdu, Copyright 2022 The Noto
  Project Authors. Both are under the same licence.
