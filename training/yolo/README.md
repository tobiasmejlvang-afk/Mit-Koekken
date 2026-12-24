# Lynscan

- [YOLOE-26s, harvestsu, revision efe5617](https://huggingface.co/harvestsu/yoloe-26s-seg-onnx/tree/efe5617127456d9f6879fc3d76141533178922f7/embin) under AGPL-3.0. Brug yoloe-26s-seg-embin.onnx og text_encoder_pe.onnx fra embin. Gem dem i en separat kopi af training/yolo. Ordliste og emb.npy medfølger. Til genberegning bruges tokenizer.json fra [Xenova CLIP](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/6b7c523703ae26e39be4b03774966f8571c7f523). Kør python embed.py for at beregne vektorerne eller brug de medfølgende. Kør python fuse.py. Koden kontrollerer de konkrete kilders SHA-256 før omdannelsen. Ved anden numerik kan de beregnede bytes afvige. Undersøg afvigelsen før brug.

Licens og kilder for ændringerne findes i [public/vision](../../public/vision) og her i mappen. Genkendelsen kører i en separat worker.
