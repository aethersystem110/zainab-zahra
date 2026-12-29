# Zainab Zahra: how the site is designed

One idea: **distance**. Far away a painting is abstract. At reading distance it is a miniature. Up close it is
colour again, one brush mark beside the next. Her two bodies of work, abstracts and Mughal miniatures, are the same
thing at two distances.

The paintings are what one comes for. They are as large as the window allows, and everything else, her name included, is
quiet beside them.

## The first screen
- A deck of album folios. The painting in front takes nearly four fifths of the height of a desk, or the width of a
  phone, and on a tablet or a small phone all that her name and the words leave. A painting that lies is as large as one
  that stands: it waits in the pile at the width of the others and grows as it comes forward.
- The front folio's margin **is** the page, so nothing is left of it but the ruled lines around the painting. The folios
  behind show as thin strips of their own pages, and the one just passed lies at the lower edge. No shadows, no rounded
  corners.
- The page is **wasli**, the paper she paints on: a warm off-white, `#f0ebe1`, measured on the bare margins of her own
  sheets, with a chalky tooth and a speck here and there. On it lies a thin wash of one colour of the painting. All pages
  are light and near each other; the paint that makes them is not, see Motion.
- Her name stands at the upper right, small and still, in line with the words below it: she wants it there. It is in the
  same place and as large in every view, and nothing moves it. Latin and Urdu alternate from painting to painting and end
  at the same point. It is *gulzar*, letters filled with a picture: thin ones, cut out of an enlarged detail of the front
  painting, with ink in it so that they can be read. At this size one sees its colour and hardly more. There is no other
  logo.
- Bottom left: the title, the year, size and material, as she writes them. Bottom right: All, Miniatures, Abstracts,
  About. Nothing else. While nobody has said which painting is what, or all are of one kind, only About is there.
- Page colours come out of the paintings, chosen by hand or by the build. It warns when the paint of a page would hardly
  show on the one before.

## Motion
- Scrolling turns the folios. The colour of the next page is thrown outward from the painting in brush strokes, like
  paint into water: it is strong and wet where it arrives, and dries behind its own front to the quiet colour of the
  page. It is a pure function of scroll position, so it runs backwards when the hand does.
- The words belong to the page: they change, and take its ink, when the strokes have gone over the place where they
  stand. A painting that passes over them covers the old words and uncovers the new ones.
- One change of page is painted after the other, each to its end. Fast scrolling skips pages, and folios that race past
  take on the colour of the page. Nothing large may flash more than three times a second.
- The way to a painting far off goes through the deck, however far it is.
- Beside an opened painting the next one is painted onto the page: its lines are ruled from corner to corner, then its
  dabs land. Going back takes them off again.
- A folio far back, or moving, is painted in broad dabs. As it arrives, finer strokes land until the painting is there.
  The same dabs, from a tiny colour grid in the page itself, are the loading state. There is never an empty box.
- One orchestrated moment: on load the window is an abstract of the first painting; the page colour is brushed over it
  and her name stays unpainted. It waits 1.2 seconds for the painting at the most, because the dabs stand in for it, and
  runs four times as fast as soon as the visitor does something. A link to one painting goes there without it.
- Pictures come in the order in which somebody would miss them: the front painting, what fills her name, the next one.
  Letters that come late are written, and what fills them soaks in. Small screens get smaller pictures.
- No colour and no picture is ever switched in a single frame: it is painted, faded or carried there. A click is
  answered at once, also while something else still moves.
- Still when nobody touches it: no frames are drawn.
- For people who ask their device for less motion, everything is a plain cut, at most one every 0.4 seconds.

## Touching it
- Move over the painting: it leans towards the pointer.
- Move over the page: the pointer leaves short strokes of the wet paint of the next page. Her name stays as it is, also
  under them.
- Move along the folios behind: they lift like a wave, and the one under the pointer says what it is. A click brings
  it forward.
- Open a painting: come closer. Her name is now the way back to the deck, and so is Close at the upper left. Scroll or
  pinch goes on until only brush marks are left, with a scale bar in real millimetres. "Life size" shows the painting at
  its real size next to a bank card.
- Rest on a dab of colour: only that colour of the painting stays. A click makes it the page. A colour that would leave
  next to nothing of the painting is no dab: the build leaves it out.
- About is the back of the folio: the front card turns over, and its back is as high as the text.
- A trackpad push turns as many folios as it is long, and at least one; its echo turns nothing. A click of a wheel turns
  exactly one.

## With a finger
- The folio sticks to the finger, up and down or to the side, and a flick is enough to turn it. A finger may start
  anywhere, also on words and buttons; there a tap does what they say.
- Under a finger that rests the painting leans towards it, until it moves on. Resting on the dabs and sliding along them shows one colour
  after the other.
- In an opened painting one tap comes three times closer and keeps the spot under the finger, two fingers do it by hand,
  and a painting that is thrown glides on. Pulling the whole painting down, or a tap on the bare page, puts it back.
- Words and buttons keep clear of cameras and of the bar at the bottom of the screen.

## With the keyboard, and by ear
- Under the painted page lies the plain one, a list of the same paintings. The keyboard finds the painting in front in
  it, and an outline around that painting shows where one is. Arrow keys turn, Enter comes closer, + and - go on from
  there, Escape goes back one step at a time.
- The keyboard never loses its place: when words are written anew, a filter changes the list or an enlarged painting
  covers a button, it goes to the same thing in its new form, or to Close.
- A painting is told as it is seen: from the deck its title, that it is not her work, what can be seen in it and where
  it comes from. Its size and material follow when it is opened.

## Long and large text
On a phone the words stand below an opened painting. It is as large as its own words allow, so one with little to read
gets more of the window. A title has room up to 80 characters and a note up to 240; the build says when one is longer.

Whoever reads larger text gets it: the paintings make room for the words, on a phone up to about one and a half times
the usual size. Where the words would leave next to nothing to a painting, or in a tiny window, the plain page takes
over, which scrolls, and goes on with the same painting.

## On paper
The plain page is printed, one painting to a sheet in its own colour. Of an opened painting only its own sheet.

## Type
Her name: Ortica Light, a thin serif drawn from the broad pen, in small letters, because she writes most of her titles
so. Its i has the slanted dot of Urdu, the *nuqta*, by which calligraphers measure their letters: the same dot stands
over the ز when her name turns into زینب زہرا. The Urdu is Noto Nastaliq, taken in at its edges until it is as light as
the Latin. Both look written with the same pen.

Savate for titles only, 24 px and up. Anek Latin 440 at 96 % width for everything else, 15 to 17 px.
Urdu is never letter-spaced and always marked `lang="ur" dir="rtl"`.

## Words
Facts and plain verbs. No slogans, no invented biography. Titles, sizes and materials stand as she wrote them, also at
the start of a line: retrograde, 8.5” x 6.5”, gouache on wasli.

Should a museum painting ever stand in for one of hers again: her name stands beside every painting, so it could pass for one of hers. That it is not
her work is therefore the first thing its caption says. The title of its page, a shared link and the picture of that
link say it too, and the text about her ends with whose the paintings are. All of this goes by itself with the last of
them. A title names what can be seen, and the museum's title follows where only a part of a painting is shown.

## Never
Small caps labels, monospace details, index numbers, middle dots, arrows on buttons, gradients, glass, blur, glow, film
grain over the paintings, cursor followers, marquee, percentage loaders, fade-up entrances, stock Mughal ornament. Sweet
pastels: every page has the warmth of the paper in it.
