// Babo's story, set into the ground of scene 4's skatepark, in the order it
// happened, in Jacob's words: the visitor drives left through it. The later
// steps come from his development notes (May 29 – July 21, 2026); the public
// repo is a June 9 snapshot, so most of them aren't in it.
//
// Each panel: title · text · image (optional, from public/images/babo-story/)
// · link (optional). Where they sit along the course is set in
// src/scene4/drive/course.js (STORY_X): one place per panel.

export const BABO_REPO = 'https://github.com/jacobkuchinsky-afk/Babo'

export const BABO_STORY = [
  {
    title: 'Fixing it up',
    text: 'I took an old RC car that didn’t work and repaired it with new parts so it could drive.',
    image: { src: '/images/babo-story/wiring.webp', alt: "The repaired car's speed controller, battery and wiring", width: 520, height: 390 },
  },
  {
    title: 'A custom chassis',
    text: 'Then I made a custom chassis for it, which went through 8 iterations, and bought a 2D LiDAR scanner.',
  },
  {
    title: 'Mapping',
    text: 'Next I built a SLAM mapper that runs on board the car, so it can map out wherever it drives.',
    image: { src: '/images/babo-story/map.webp', alt: 'A map Babo made, in its dashboard', width: 448, height: 642, pixelated: true },
  },
  {
    title: 'Finding itself',
    text: 'Set it down anywhere on a saved map and it works out where it is by matching what its laser sees against the map. I got that from over a minute, often with no answer, down to 13 seconds.',
  },
  {
    title: 'Driving itself',
    text: 'With that, I built the driving algorithm. It runs fully on board with no internet, and can drive to any point on a map it has already made.',
  },
  {
    title: 'Dodging new things',
    text: 'If something’s in the way that isn’t on its map, it marks it and plans a new route around it, but only once it’s sure where it is.',
    image: { src: '/images/babo-story/plan.webp', alt: "Babo's route planner on a map of the first floor, with its start and goal", width: 876, height: 834 },
  },
  {
    title: 'Five days of “won’t drive”',
    text: 'For five days it wouldn’t move. A motor wire snapped, I was sure the speed controller was dead, and then a multimeter showed it was really both batteries. New batteries, and it drove again. Now it checks its own battery.',
    image: { src: '/images/babo-story/broken-wire.webp', alt: 'The motor wire that snapped, held up between two fingers', width: 520, height: 390 },
  },
  {
    title: 'It fixes itself',
    text: 'After every run it writes a plain-English report on why it did what it did. One button sends that to Claude on my laptop, which finds the problem, fixes the robot’s code and puts it back on the car.',
    link: { href: BABO_REPO, label: 'Babo on GitHub' },
  },
]
