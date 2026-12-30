# Where the sounds come from

Cam picked four stock sounds from Pixabay and sent them as `.mp3`. Pixabay's licence allows using them inside
a project like this mod, but not handing the plain files on, so the `.mp3` files are NOT kept in this
repository (see `.gitignore`). What is kept: the converted `.ogg` files in `cooking-plus/build/sounds/`
(made by `cooking-plus/tools/sounds/make_sounds.py`), which the build packs into the resource pack.

To run `make_sounds.py` again, download the four sounds from Pixabay and put them in this folder under
exactly these names:

| file name here | title on Pixabay | by | Pixabay id | length |
| --- | --- | --- | --- | --- |
| `bretbernhoft-microwave-02-463702_2.mp3` | Microwave 02 kitchen appliance sound effect | bretbernhoft | 463702 | 2:06 |
| `freesound_community-microwave-button-82493.mp3` | Microwave (button) | freesound_community | 82493 | 0:01 |
| `dragon-studio-coffee-pouring-into-a-cup-467478.mp3` | Coffee Pouring into a Cup | DRAGON-STUDIO | 467478 | 0:03 |
| `floraphonic-knife-cut-veggies-foley-4-211705.mp3` | Knife Cut Veggies Foley 4 | floraphonic | 211705 | 0:06 |

Sound ids in the game: `cp.microwave_run`, `cp.microwave_button`, `cp.coffee_pour`, `cp.knife_cut`.
