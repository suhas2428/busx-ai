# Tamil voice

`words.onnx` and `sound.onnx` are the Tamil model of [Indic-TTS](https://github.com/AI4Bharat/Indic-TTS) by AI4Bharat at IIT Madras (FastPitch and HiFi-GAN V1), under the MIT licence in `LICENSE.txt`. It was taught from recordings of one woman and one man speaking Tamil. BUSX AI did not train it.

What was changed here:

- Converted from PyTorch to ONNX, so it runs in Node without Python. `words.onnx` turns letters into sounds and says how long each lasts. `sound.onnx` turns those into 22 kHz audio.
- Weights are stored in 16 bits instead of 32 to halve the size. The sound differs from the original by about 0.05 dB.

`src/server/voice/tamil` runs it, and writes numbers, times, names and English words in Tamil letters first, since the model knows no others.
