import cover from '../../assets/stories/buxa/01-cover.png'
import whereIsBuxa from '../../assets/stories/buxa/02-where-is-buxa.png'
import livingJungle from '../../assets/stories/buxa/03-living-jungle.png'
import wildlifeHighway from '../../assets/stories/buxa/04-wildlife-highway.png'
import tigerReturn from '../../assets/stories/buxa/05-tiger-return.png'
import buxaFort from '../../assets/stories/buxa/06-buxa-fort.png'
import whyVisit from '../../assets/stories/buxa/07-why-visit.png'

export const buxaStory = {
  id: 'buxa',
  title: 'The Hidden Jungle of Bengal',
  subtitle: 'Buxa Tiger Reserve',
  cover,
  accent: '#F4A040',
  slides: [
    { type: 'image', image: cover,           duration: 5500 },
    { type: 'image', image: whereIsBuxa,      duration: 7000 },
    { type: 'image', image: livingJungle,     duration: 7000 },
    { type: 'image', image: wildlifeHighway,  duration: 7000 },
    { type: 'image', image: tigerReturn,      duration: 7000 },
    { type: 'image', image: buxaFort,         duration: 7000 },
    { type: 'image', image: whyVisit,         duration: 7000 },
    {
      type: 'cta',
      duration: 9000,
      eyebrow: 'Dooars · Alipurduar',
      heading: 'Ready to walk among the tigers?',
      body: 'Buxa Tiger Reserve is real, reachable, and waiting — trails, watchtowers, an 1865 fort, and an elephant corridor that connects two countries.',
      ctaLabel: 'Explore Buxa',
      to: '/places/explore?region=dooars',
    },
  ],
}
