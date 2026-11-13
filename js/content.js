// ─────────────────────────────────────────────────────────────────────────────
//  All site content lives here. Swap the stand-ins for the photographer's own
//  name, words and photographs; the layout adapts to any number of rolls/frames.
//
//  Image fields:  src = large (≈1800px long edge)   sm = small (≈760px)
//                 w/h = pixel size of `src` (keeps the layout from jumping)
//                 pos = focal point for crops (CSS object-position)
//                 exif / place = optional caption details (illustrative values!)
// ─────────────────────────────────────────────────────────────────────────────

(function () {
const f = (roll, n, w, h, alt, pos, exif, place) => ({
  src: `images/${roll}-${n}.webp`,
  sm: `images/${roll}-${n}-sm.webp`,
  w, h, alt, pos, exif, place,
});

window.SITE = {
  // While true, the footer notes that the photographs are stand-ins (see CREDITS.md).
  demo: true,

  name: { first: 'Ada', last: 'Morrow' },
  role: 'Portrait & editorial photographer',
  city: 'Lagos',
  country: 'Nigeria',
  timezone: 'Africa/Lagos',
  tzLabel: 'WAT',
  coords: '6.45° N · 3.39° E',
  email: 'hello@adamorrow.studio',
  heroLine: 'Portraits that take their time to arrive. Lagos, and wherever the light is better.',
  socials: [
    { label: 'Instagram', url: 'https://instagram.com/' },
    { label: 'Behance', url: 'https://behance.net/' },
    { label: 'WhatsApp', url: 'https://wa.me/' },
  ],

  // Prints that develop in the hero tray: [roll slug, frame index (0-based)].
  heroPrints: [
    ['low-light', 0],
    ['primary', 0],
    ['low-light', 1],
    ['owambe', 2],
  ],

  rolls: [
    {
      slug: 'low-light',
      title: 'Low Light',
      kind: 'Portrait',
      year: '2025',
      place: 'Yaba studio, Lagos',
      story: 'One bulb, one room, no rush. A series about the faces people make once they stop performing for the camera, lit so that the face is the last thing to arrive.',
      marks: { select: 0, cross: 4 },
      frames: [
        f('low-light', '01', 1800, 1800, "A woman's face emerging from deep shadow, lit from one side.", '50% 42%', 'f/2 · 1/125 · ISO 640', 'Yaba, Lagos'),
        f('low-light', '02', 1440, 1800, 'A man with gold paint across his face and shoulders, against black.', '50% 28%', 'f/2.8 · 1/160 · ISO 400', 'Yaba, Lagos'),
        f('low-light', '03', 1800, 1200, 'A woman in a headscarf half-lost in darkness, green lipstick catching the light.', '50% 45%', 'f/1.8 · 1/100 · ISO 800', 'Yaba, Lagos'),
        f('low-light', '04', 1224, 1800, 'A woman crowned with green leaves, looking over her shoulder.', '50% 26%', 'f/2.2 · 1/125 · ISO 500', 'Yaba, Lagos'),
        f('low-light', '05', 1440, 1800, 'A woman in profile against warm darkness, earrings catching the key light.', '50% 34%', 'f/2 · 1/80 · ISO 800', 'Yaba, Lagos'),
        f('low-light', '06', 1200, 1800, 'A woman with an afro puff and blue cloth at her shoulders, lit softly from above.', '50% 30%', 'f/2.8 · 1/125 · ISO 400', 'Yaba, Lagos'),
      ],
    },
    {
      slug: 'primary',
      title: 'Primary',
      kind: 'Editorial',
      year: '2025',
      place: 'Surulere, Lagos',
      story: 'Colour as costume. Red walls, yellow walls, red cloth on red skin tones: a set of editorial portraits where the backdrop talks back.',
      marks: { select: 5, cross: 2 },
      frames: [
        f('primary', '01', 1192, 1800, 'A woman wrapped in a red hood against a red wall.', '50% 34%', 'f/4 · 1/200 · ISO 200', 'Surulere, Lagos'),
        f('primary', '02', 1200, 1800, 'A woman in a printed blouse and white collar against a deep red wall.', '50% 26%', 'f/4 · 1/250 · ISO 200', 'Surulere, Lagos'),
        f('primary', '03', 1013, 1800, 'A man in a checked sweater against a saturated yellow wall.', '50% 28%', 'f/5.6 · 1/250 · ISO 100', 'Ikeja, Lagos'),
        f('primary', '04', 1012, 1800, 'A woman with long braids in a black leather jacket, on a tan backdrop.', '50% 26%', 'f/4 · 1/200 · ISO 200', 'Surulere, Lagos'),
        f('primary', '05', 1440, 1800, 'A woman with sculpted braids and a feathered jacket, on olive green.', '50% 26%', 'f/2.8 · 1/200 · ISO 320', 'Victoria Island, Lagos'),
        f('primary', '06', 1287, 1800, 'A woman laughing inside a red hood, red on red.', '50% 34%', 'f/4 · 1/200 · ISO 200', 'Surulere, Lagos'),
      ],
    },
    {
      slug: 'silver',
      title: 'Silver',
      kind: 'Monochrome',
      year: '2024–25',
      place: 'Lagos & Abeokuta',
      story: 'Black and white, because some faces already carry all the colour they need. Portraits and streets printed in silver.',
      marks: { select: 1, cross: 5 },
      frames: [
        f('silver', '01', 1440, 1800, 'Black-and-white portrait of a woman with braided hair, looking straight into the lens.', '50% 30%', 'f/2.8 · 1/125 · ISO 400', 'Lagos'),
        f('silver', '02', 1800, 1200, 'Black-and-white portrait of a young man, half smiling.', '50% 40%', 'f/2 · 1/160 · ISO 400', 'Abeokuta'),
        f('silver', '03', 1200, 1800, 'Black-and-white portrait of a woman in a headscarf and dark glasses.', '50% 30%', 'f/2.8 · 1/250 · ISO 200', 'Lagos'),
        f('silver', '04', 1350, 1800, 'A woman in a patterned dress among dense leaves, in black and white.', '50% 30%', 'f/2 · 1/200 · ISO 400', 'Abeokuta'),
        f('silver', '05', 1800, 1200, 'A man pushing a loaded handcart down a Lagos street, in black and white.', '50% 50%', 'f/8 · 1/500 · ISO 400', 'Lagos Island'),
        f('silver', '06', 1800, 1200, 'Shopfronts and passers-by on a Lagos street, in black and white.', '50% 50%', 'f/8 · 1/500 · ISO 400', 'Lagos Island'),
      ],
    },
    {
      slug: 'danfo-hours',
      title: 'Danfo Hours',
      kind: 'Street',
      year: '2024',
      place: 'Lagos Mainland',
      story: 'Lagos at the speed of a yellow bus: hawkers, okadas, porters and the hour before the rain. Shot on foot, mostly between stops.',
      marks: { select: 1, cross: 4 },
      frames: [
        f('danfo-hours', '01', 1440, 1800, 'A hawker carrying a glass snack box on his head through tall grass.', '50% 30%', 'f/4 · 1/500 · ISO 200', 'Ikorodu Road'),
        f('danfo-hours', '02', 1800, 1200, 'Yellow danfo buses lined up on a wet street after rain.', '50% 55%', 'f/5.6 · 1/250 · ISO 400', 'Oshodi'),
        f('danfo-hours', '03', 1350, 1800, 'Okada riders in orange vests weaving through traffic.', '50% 40%', 'f/4 · 1/1000 · ISO 400', 'Ojuelegba'),
        f('danfo-hours', '04', 1440, 1800, 'A porter hauling a cart stacked with sacks through a market.', '50% 45%', 'f/5.6 · 1/500 · ISO 200', 'Mile 12'),
        f('danfo-hours', '05', 1800, 1556, 'Late sun on cars and buses jammed along a Lagos road.', '50% 50%', 'f/8 · 1/320 · ISO 200', 'Yaba'),
        f('danfo-hours', '06', 1800, 1205, 'Bus conductors beside a yellow danfo at a busy roadside.', '50% 45%', 'f/5.6 · 1/500 · ISO 200', 'Obalende'),
      ],
    },
    {
      slug: 'tide',
      title: 'Tide',
      kind: 'Documentary',
      year: '2024',
      place: 'Tarkwa Bay & Elegushi',
      story: 'Sundays on the Atlantic edge. Surfers, uncles in good shirts, and the water that keeps everyone honest.',
      marks: { select: 0, cross: 4 },
      frames: [
        f('tide', '01', 1800, 1200, 'Men in bright shirts dancing in the shallow surf.', '50% 50%', 'f/5.6 · 1/1000 · ISO 200', 'Tarkwa Bay'),
        f('tide', '02', 1200, 1800, 'A surfer walking into the sea with his board under his arm.', '50% 60%', 'f/8 · 1/800 · ISO 100', 'Tarkwa Bay'),
        f('tide', '03', 1200, 1800, 'A surfer cutting across a green wave.', '50% 50%', 'f/5.6 · 1/2000 · ISO 200', 'Tarkwa Bay'),
        f('tide', '04', 1800, 1200, 'A group of friends laughing in the shallows.', '50% 50%', 'f/5.6 · 1/1000 · ISO 200', 'Elegushi'),
        f('tide', '05', 1800, 1200, 'Friends wading into the surf on a Sunday afternoon.', '50% 50%', 'f/5.6 · 1/1000 · ISO 200', 'Elegushi'),
        f('tide', '06', 1200, 1800, "A lone figure at the water's edge under a pale sky.", '50% 60%', 'f/8 · 1/800 · ISO 100', 'Tarkwa Bay'),
      ],
    },
    {
      slug: 'owambe',
      title: 'Owambe',
      kind: 'Ceremony',
      year: '2023–25',
      place: 'Lagos & Ibadan',
      story: 'Weddings, aso-ebi and the second outfit. I photograph the party, not the poses, and I stay for the last dance.',
      marks: { select: 2, cross: 5 },
      frames: [
        f('owambe', '01', 1800, 1201, 'A couple in cream and gold aso-oke, the bride holding a beaded fan.', '50% 40%', 'f/2.8 · 1/250 · ISO 400', 'Ikoyi, Lagos'),
        f('owambe', '02', 1196, 1800, 'A couple in matching magenta, smiling for the family.', '50% 30%', 'f/2.8 · 1/320 · ISO 200', 'Ibadan'),
        f('owambe', '03', 1800, 1202, 'A woman in a coral-beaded headdress and fur stole, lit warm.', '50% 35%', 'f/2 · 1/160 · ISO 800', 'Lekki, Lagos'),
        f('owambe', '04', 1200, 1800, 'A couple in black traditional attire walking hand in hand.', '50% 40%', 'f/2.8 · 1/400 · ISO 200', 'Ibadan'),
        f('owambe', '05', 1800, 1314, 'A groom in a blue suit and his bride in lace, outside the family house.', '50% 40%', 'f/2.8 · 1/400 · ISO 200', 'Ibadan'),
        f('owambe', '06', 1800, 1200, 'Two hands joined, a ring catching the light.', '50% 50%', 'f/2 · 1/250 · ISO 400', 'Ikoyi, Lagos'),
      ],
    },
  ],

  studio: {
    portrait: f('studio', '01', 1200, 1800, 'A photographer raising her camera in a dark studio.', '50% 30%'),
    portraitCaption: 'In the studio, Yaba',
    manifesto: 'I photograph people the slow way: one light, one room, no rush. Everyone performs for the first ten frames. I am there for frame eleven.',
    facts: [
      ['Based in', 'Lagos, Nigeria'],
      ['Works', 'Worldwide, on request'],
      ['Shoots', 'Digital & 35mm film'],
      ['Replies', 'Within two working days'],
    ],
    services: [
      ['Portraits', 'Personal, founder & artist portraits'],
      ['Editorial', 'Magazine stories and covers'],
      ['Campaigns', 'Brand imagery with a point of view'],
      ['Ceremonies', 'Weddings, owambe, the second outfit'],
      ['Documentary', 'Long-form stories, self-initiated or commissioned'],
    ],
  },

  // The commission sentence. Each slot becomes an inline select.
  brief: {
    kind: ['portrait', 'editorial', 'campaign', 'wedding', 'documentary'],
    forWhom: ['myself', 'a magazine', 'a brand', 'my family', 'an artist'],
    where: ['Lagos', 'Abuja', 'Accra', 'somewhere new'],
    when: ['this month', 'next month', 'in three months', 'later this year', 'sometime next year'],
    length: ['a couple of hours', 'half a day', 'a full day', 'a few days'],
    use: ['personal use', 'print', 'social', 'a campaign', 'a book'],
  },
};
})();
