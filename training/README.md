# Lokal billedgenkendelse i Mit Køkken 1.1.0

Kørslen foregår i en Web Worker i samme installation som appen. Se [kildekode og modeldata](../public/vision/) og [licenser](../public/vision/info.html). Arbejdsfilerne her licenseres under [GNU AGPL v3](../public/vision/AGPL-3.0.txt). De oprindelige filer beholder deres egne licenser.

## Datagrundlag

- [Smart Fridge YOLO11n](https://huggingface.co/BeimingJingli/smart-fridge-yolo11n/tree/efd07f21962e1a1d9d21b102ab870e1fa2f88980) fra BeimingJingli, AGPL v3. Brug [model.onnx](https://huggingface.co/BeimingJingli/smart-fridge-yolo11n/resolve/efd07f21962e1a1d9d21b102ab870e1fa2f88980/model.onnx) som `work/models/fridge.onnx`. Det oprindelige [best.pt](https://huggingface.co/BeimingJingli/smart-fridge-yolo11n/resolve/efd07f21962e1a1d9d21b102ab870e1fa2f88980/best.pt) og [træningsindstillinger](../public/vision/training_config.txt) er tilgængelige. Modellen er trænet på [fridge food images v14](https://universe.roboflow.com/fridge-dataset/fridge-food-images/dataset/14). Ændringen fra 640 til 384 pixels tilpasser faste ankergitre, dimensioner og trinlængder. De trænede parametre er bevaret.
- [ONNX Model Zoo, MobileNet V2 1.0 INT8 opset 12](https://github.com/onnx/models/tree/main/validated/vision/classification/mobilenet), Apache 2.0. Brug `mobilenetv2-12-int8.onnx` som `work/models/mobile.onnx`. Kontrolsummen tjekkes ved udtræk. Netværket deles ved det sidste gennemsnitslag. Ved flere varer kan de oprindelige ImageNet-vægte supplere varemodellen med en anden vurdering af et udsnit. Beregningen genbruger de samme 1.280 værdier. Farveområder vælges kun som forslag til placering. En indholdsbetegnelse kræver en modelvurdering. Modellen leverer 1.280 værdier for et RGB-foto på 224 × 224 pixels.
- [Grocery Store Dataset](https://github.com/marcusklasson/GroceryStoreDataset), MIT. Klasson, Zhang & Kjellström, [A Hierarchical Grocery Store Image Dataset with Visual and Semantic Labels](https://arxiv.org/abs/1901.00711), WACV 2019. Brug [ZIP-arkivet](https://github.com/marcusklasson/GroceryStoreDataset/archive/refs/heads/master.zip) som `work/grocery-data/GroceryStoreDataset-master.zip`. SHA-256 er `13e7c675ce247c1769d873a622420c5405ac7da8b71510adbd994460f474fd84`. Billederne følger ikke med udgivelsen.
- ONNX Runtime Web 1.23.2 fra [npm](https://www.npmjs.com/package/onnxruntime-web/v/1.23.2). Browseren bruger WASM med én tråd. De tre nødvendige filer fra dist samt licenser ligger i public/vision. Der hentes ingen kode fra et eksternt CDN under analysen.

## Genskab modeldata

Brug Python 3.12 med NumPy 2.5.5, ONNX 1.23.2, ONNX Runtime 1.32.0 og Pillow. Kør fra projektroden i en separat klon med de tre ovennævnte filer på plads. Behold arbejdsfiler lokalt. Brug den fulde app fra udgivelsen, hvis du kun vil køre den.

```sh
python training/resize.py
python training/imagenet.py
python training/extract.py
python training/fit.py
```

Der anvendes 43 overordnede klasser. Kun train.txt bruges til at estimere middelværdi, klassecentre og lineære vægte med L2-regularisering. Val.txt bruges til at vælge regularisering og temperatur ud fra logaritmisk tab. Test.txt holdes ude af træning og indstilling. Hver billedvektor normaliseres før og efter centrering. Den binære fil indeholder middelværdien, vægtene og de normaliserede klassecentre som little-endian float32. Koden i classifier.mjs afviser forslag ved lav estimeret sandsynlighed eller lav cosinuslighed med klassecentret. Værdierne er interne sorteringssignaler.

Filerne skrives i `work/models`. Brug `fridge-fast.onnx` som `public/vision/fridge.onnx` og `produce.onnx` som `public/vision/mobile.onnx`. Kopiér `params.mjs`, `imagenet.bin` og `produce.bin` til samme mappe. Kontrollér SHA-256 for detektoren i worker.mjs ved ændringer. Byg både lokal og offentlig udgave igen. Forskellige CPU'er og biblioteker kan påvirke flydende kommatal.

## Afprøvning

```sh
python training/evaluate.py --temperature TEMPERATUR --min-prob 0.65 --min-match 0.18
```

Erstat TEMPERATUR med værdien fra den dannede params.mjs (0.05043351774789089 i denne udgave). Evalueringen tester kun klassifikatoren på enkeltbilleder. Den måler hverken lokalisering på en fuld hylde, filtrering af farve og kontrast i browseren eller detektorens alternative forslag.

Brug `pnpm test` til geometri, modelintegritet og negative kontroller. Til en samlet browserprøve angives miljøvariablen VISION_DIR med en ekstern mappe med egne testfotos og en expected.json med fx `[{"file":"tomat.jpg","expected":["tomat"]}]`. Kør `node tests/vision-browser.mjs http://127.0.0.1:4173/ tomat` og `node tests/vision-offline.mjs http://127.0.0.1:4173/ tomat.jpg`. Flere fotos kan angives til den første prøve. Tilføj `--shelf` til den for at prøve flere varer pr. billede.

