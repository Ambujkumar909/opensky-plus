# Notices

Jarvis contains code from these projects. Each notice below stays with every copy.

## Opensky

https://github.com/saadkamal/opensky, version 0.9.19 (commit 5d243b03eb13c60502d82429456b4be5155cf2e1), with its history kept in this repository.

> MIT License
>
> Copyright (c) 2026 Saad Kamal and Opensky contributors
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## Freefall

https://github.com/walidboulanouar/freefall, version 0.4.0 (commit e2644207c196d70f737a4a4260e30a34baefe470). Used as the reference for the features in [GAPS.md](GAPS.md). Files that adapt its code say so at the top.

> MIT License
>
> Copyright (c) 2026 Freefall contributors
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## sherpa-onnx and ONNX Runtime

https://github.com/k2-fsa/sherpa-onnx, Apache License 2.0, and https://github.com/microsoft/onnxruntime, MIT License, both unchanged from npm. They run the speech models that people add in Settings.

Those models are downloaded only when somebody asks for one: Parakeet TDT 0.6B v3 and Canary 180M Flash by NVIDIA, CC BY 4.0, converted by the sherpa-onnx project, and Whisper by OpenAI, MIT License, converted by the whisper.cpp project.

## TinyASR

https://github.com/dkaraush/tinyasr (commit 82df8aaa266baacd80f54f80459028dd24e55b31), Apache License 2.0, unchanged. The Windows app brings it as a library, with its license beside it.

Its models for speech and for telling languages apart come with the Windows app too, unchanged, from https://huggingface.co/TelegramMessenger/TinyASR, Apache License 2.0. They were trained on YODAS v3, CC BY 3.0. The one that finds speech in a clip is Silero VAD, https://github.com/snakers4/silero-vad, MIT License.

## Hanken Grotesk

https://github.com/marcologous/hanken-grotesk, SIL Open Font License 1.1, unchanged from the npm package @fontsource-variable/hanken-grotesk. Its license is in packaging/licenses/hanken-grotesk.txt.

"Opensky", "Freefall", "Skydive" and "ChatGPT" belong to their owners. They are named here only to say what this project is based on, compatible with or compared to.
