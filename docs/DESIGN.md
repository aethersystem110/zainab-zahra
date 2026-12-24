# Zainab Zahra: how the site is designed

One idea: **distance**. Far away a painting is abstract. At reading distance it is a miniature. Up close it is
brush marks again. Her two bodies of work, abstracts and Mughal miniatures, are the same thing at two distances.

## The first screen
- A deck of album folios. The front folio's margin colour **is** the page colour, so the painting sits directly on
  the page. The folios behind show as strips of their own page colours. No shadows, no rounded corners, flat colour.
- Her name flanks the deck in *gulzar*: huge letters cut out of an enlarged detail of the front painting, with a thin
  ink outline. Latin and Urdu alternate from folio to folio. There is no other logo.
- Bottom left: the title and its facts. Bottom right: All, Miniatures, Abstract, About. Nothing else.

## Motion
- Scrolling turns the folios. The next page colour is thrown outward from the painting in brush strokes; it is a pure
  function of scroll position, so it runs backwards when the hand does. Fast scrolling skips pages, never flashes.
- A folio far back, or moving, is painted in broad dabs. As it arrives, finer strokes land until the painting is there.
  The same dabs, from a tiny colour grid in the page itself, are the loading state. There is never an empty box.
- One orchestrated moment: on load the window is an abstract of the first painting; the page colour is brushed over it
  and her name stays unpainted.
- Still when nobody touches it: no frames are drawn.

## Touching it
- Move over the painting: her name becomes the magnifying glass and shows that spot.
- Move over the page: the pointer leaves short strokes that let the next page show through.
- Point at a folio behind: it lifts and says what it is. Click brings it forward.
- Open a painting: come closer. Scroll or pinch goes on until only brush marks are left, with a scale bar in real
  millimetres. Colours from the painting can be isolated, and one click makes one the page. "Life size" shows the
  painting at its real size next to a bank card.
- About is the back of the folio: the front card turns over.

## Type
Savate (name and titles only, 24 px and up). Anek Latin 440 at 96 % width for everything else, 15 to 17 px.
Urdu is never letter-spaced and always marked `lang="ur" dir="rtl"`.

## Words
Facts and plain verbs. No slogans, no invented biography. Museum paintings are always named as stand-ins.

## Never
Cream-and-serif, small caps labels, monospace details, index numbers, middle dots, arrows on buttons, gradients,
glass, blur, glow, film grain, cursor followers, marquee, percentage loaders, fade-up entrances, stock Mughal ornament.
