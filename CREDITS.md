# Credits

## 3D models

### Trijet (`public/models/trijet.glb`)

Derived from the McDonnell Douglas MD-11F model in "MD-11 for FlightGear" (https://github.com/Octal450/MD-11), Copyright (c) Josh Davidson (Octal450) and contributors, licensed under the GNU General Public License v2.0 (https://www.gnu.org/licenses/old-licenses/gpl-2.0.html).

Modified: all airline branding and markings removed, repainted, parts separated and renamed, interior removed, optimized for web. The modified model (`trijet.glb`) is likewise distributed under GPL-2.0; its editable source (`assets-src/trijet.blend`) is available on request.

## Fonts

### Permanent Marker (the opening's "Hi. I'm Jacob")

Permanent Marker by Font Diner (https://fonts.google.com/specimen/Permanent+Marker), licensed under the Apache License 2.0 (`assets-src/fonts/PermanentMarker-LICENSE.txt`). Only the outlines of the letters used are shipped, converted to SVG paths by `scripts/intro/glyphs.py`.

### Rubik Dirt (scene 4's story titles and the GO LEFT paint)

Rubik Dirt by the Rubik Filtered Project Authors (https://fonts.google.com/specimen/Rubik+Dirt), licensed under the SIL Open Font License 1.1 (`assets-src/fonts/RubikDirt-OFL.txt`). Shipped as `public/fonts/rubik-dirt-caps.woff2`, cut down to capitals, digits and punctuation by `scripts/fonts.sh`.

### Chewy (Babo's name in scene 4)

Chewy by Sideshow (https://fonts.google.com/specimen/Chewy), licensed under the Apache License 2.0 (`assets-src/fonts/Chewy-LICENSE.txt`). Shipped as `public/fonts/chewy-400.woff2` (latin).

### Ubuntu (scene 4's story text)

Ubuntu by Dalton Maag for Canonical (https://fonts.google.com/specimen/Ubuntu), licensed under the Ubuntu Font Licence 1.0 (`assets-src/fonts/Ubuntu-UFL.txt`). Shipped as `public/fonts/ubuntu-400.woff2` and `ubuntu-700.woff2` (latin).

### Caveat (the pen writing on the taped photo)

Caveat by The Caveat Project Authors (https://fonts.google.com/specimen/Caveat), licensed under the SIL Open Font License 1.1 (`assets-src/fonts/Caveat-OFL.txt`). Shipped as `public/fonts/caveat-note.woff2`, cut down to the letters written on the photo by `scripts/fonts.sh`.

## Logos

### GitHub, YouTube and LinkedIn (the opening's links, `src/intro/logos.json`)

Outlines from Simple Icons (https://simpleicons.org), CC0 1.0: GitHub and YouTube from version 16.36.0, LinkedIn from 9.21.0. The logos are trademarks of GitHub, Inc., Google LLC and LinkedIn Corporation, used only to link to Jacob's profiles there.

## Sound effects

All from Freesound (https://freesound.org), released under CC0 1.0 (public domain). Cut, filtered, levelled and looped by `scripts/audio/build.py` into `public/audio/`.

- Engines (`engine-idle`, `engine-roar`): "Embraer 175: Take off and climb (more engine)" by flood-mix (https://freesound.org/s/504723/)
- Boost (`rocket`): "Rocket1.wav" by DylanTheFish (https://freesound.org/s/453369/)
- Boost lighting (`boost`): "Eurofighter afterburner woomph" by surrey_film (https://freesound.org/s/162242/), with "Heavy Impacts" by Nightflame (https://freesound.org/s/397596/)
- Dive (`wind`): "Ambiance_Wind_Strong_Warehouse_Loop.wav" by Nox_Sound (https://freesound.org/s/591664/)
- Runway skid (`grind`, part of `touchdown`): "metal heavy drag concrete oil drum.wav" by kyles (https://freesound.org/s/452647/)
- Touchdown and the red button (`touchdown`, part of `press`): "Heavy Impacts" by Nightflame (https://freesound.org/s/397596/)
- Toggle switch (`click`): "Switch Flip #1" by IanStarGem (https://freesound.org/s/278205/)
- Throttle detent (`tick`): "Close switch/hatch on tape machine" by hanneswannerberger (https://freesound.org/s/275630/)
- Red button (`press`): "Big heavy button press" by bog.dan.0 (https://freesound.org/s/615298/)
- Enemy shot (`pew`): "blaster shot single 5.wav" by MikeE63 (https://freesound.org/s/466867/)
- Engine hit (`hit`): "Explosion 1.wav" by Deganoth (https://freesound.org/s/165911/)
- Drop (`zip`): "Whoosh For Whip Zoom" by BennettFilmTeacher (https://freesound.org/s/486234/)
- Flameout coughs (`cough`): "S012_Engine_Backfire_Mono.wav" by Pól (https://freesound.org/s/385935/)

### Babo's skatepark (scene 4)

- Babo's motor (`babo-motor`): "Electric Train Motor Idle - Loop (Queensland Rail InterCity Express)" by JotrainG (https://freesound.org/s/700034/)
- His wheels (`babo-roll`): "skateboard rolling.wav" by rabbydaw (https://freesound.org/s/504879/)
- The course rising (`babo-rise`): "Cracking Earthquake (cracking soil, cracking stone)" by uagadugu (https://freesound.org/s/222521/)
- Pieces coming up (`babo-pop`, part of `babo-slam`): "Thud.ogg" by egomassive (https://freesound.org/s/536766/)
- Landings (`babo-land`): "skateboard drop 1" by FOSSarts (https://freesound.org/s/740121/)
- Cones (`babo-cone`): "found trashbin plastic hit.wav" by apinasaundi (https://freesound.org/s/405655/)
- The seesaw (`babo-slam`): "wooden impact" by agaisgsbs (https://freesound.org/s/803551/)
- Through the ground (`babo-smash`): "BODY FALL - V HVY - DIRT" by leonelmail (https://freesound.org/s/504626/), "Bag of rubble being tossed" by Sadiquecat (https://freesound.org/s/691986/) and "Rubble Trouble" by magnuswaker (https://freesound.org/s/758580/)
- The air off the cliff reuses the flight's `wind`.
