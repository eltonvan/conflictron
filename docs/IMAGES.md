# Hope-ladder images (video screen)

Generated, not photographed: fully abstract, non-representational paintings (colour, form, texture, gesture) that run both ways, from dread and despair to joy and hope, with no recognisable objects, people or places. They are
only a backdrop for the video screen (source IMAGES, see docs/SOUND_MAPPING.md): the waveform and faint data motifs are drawn over them.

## Ladder
`prompts/ladder.json` defines 9 steps. `step_0` is the darkest, `step_8` the most joyful: dread, despair, cold, rubble-dust, thaw,
dawn, green, warm, joy. Each step has 4 prompt variants, cycled over its images (12 per step by default). Shared words
(`style`) and one negative prompt are added to every image.

## Generate
`python3 tools/gen_images.py` (details in the script's header). Needs `COMFY_HOST` and `COMFY_TOKEN` in the environment or in
the git-ignored `.env` (see `.env.example`). It only submits ordinary image jobs with the output prefix `conflictrack_ladder`;
it changes no workflow, model, node or setting on the server and downloads no models. About 7 s per image (768x448, 24 steps).
- Output: `assets/ladder/step_N/NN.jpg` and `assets/ladder/manifest.json` (prompt, negative prompt, checkpoint, seed, sampler,
  size, time). `assets/` is git-ignored; `prompts/ladder.json`, the manifest format and this file are tracked.
- Resume: each image is written as soon as it is finished and the manifest after every image, so an interrupted run
  continues where it stopped (`--dry-run` shows what is missing). Seeds are `base_seed + step*1000 + index`: the same
  prompts give the same images.
- Change a prompt: edit `ladder.json`, delete that step's folder (and its manifest entries are replaced on regeneration), run again.

## Model and licence
Stable Diffusion 1.5 (`v1-5-pruned-emaonly.safetensors`), the only checkpoint on the ComfyUI server. As far as I know it is
released under the CreativeML OpenRAIL-M licence, which allows non-commercial and commercial use with use restrictions
(no harassment, no disinformation, ...). Check the model card before publishing the work; the generated images are the
project's own output. A better checkpoint would be a download, which needs your OK first.

## Known limits
Earlier versions: flat gradients (grey haze), then figurative painted scenes; both were replaced by gestural abstract painting. SD 1.5 sometimes ignores 'dark' (a blue sky behind burnt trees); regenerate single steps with `--steps` after editing prompts. Resolution is 768x448; the screen renderer scales and adds grain.
