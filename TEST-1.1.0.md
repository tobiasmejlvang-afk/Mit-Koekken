# Mit Køkken 1.1.0 · Test af billedgenkendelse og hastighed

## Det vigtigste i brug

Tag et foto pr. hylde. Hvis en vare er lille, brug **Undersøg én vare på fotoet**, eller tag et nærbillede. Vælg selv de rigtige forslag. Kontrollér navne og eventuel tekst. Et foto kan ikke fortælle, hvor meget der er tilbage i en karton, eller om en vare stadig er god.

## Nærbilleder

Den lokale klassifikator bruger [MobileNet V2](https://github.com/onnx/models/tree/main/validated/vision/classification/mobilenet) som billedmodel. Det nye klassifikationslag blev trænet på 2.640 billeder i 43 varegrupper. 296 andre billeder blev brugt til valg af regularisering og kalibrering. Data stammer fra [Grocery Store Dataset](https://github.com/marcusklasson/GroceryStoreDataset) af Klasson, Zhang og Kjellström, WACV 2019.

Af de 2.485 officielle testfotos blev de 20, der tidligere havde været brugt under afprøvningen, trukket fra hovedmålingen. Ingen testfil havde samme SHA-256 som en trænings- eller valideringsfil. Modellen blev kørt i ONNX Runtime på CPU. Grænserne var fastsat på forhånd til 0,65 for modelscore og 0,18 for lighed med klassecentret.

| Resultat | Uafhængige billeder | Hele testsættet |
|---|---:|---:|
| Testede fotos | 2.465 | 2.485 |
| Korrekt førstevalg uden frasortering | 2.004 | 2.022 |
| Rigtigt forslag efter frasortering | 1.837 | 1.854 |
| Forkert forslag efter frasortering | 226 | 227 |
| Intet forslag | 402 | 404 |
| Andel af billeder med forslag | 83,7 % | 83,7 % |
| Rigtige blandt forslagene | 89,0 % | 89,1 % |
| Rigtigt forslag blandt alle billeder | 74,5 % | 74,6 % |

Tallene måler klassifikatoren på butiksbilleder. De siger ikke, hvor meget en telefon kan finde på en hel hylde, eller hvor godt appen håndterer ukendte produkter. I browseren bruges desuden billedkontrol, en objektdetektor og ved flere varer en supplerende vurdering med de oprindelige ImageNet-vægte.

## Fotos i browseren

I en separat udviklingsprøve i Edge fandt nærbilledet 18 rigtige varegrupper på 23 billeder af enkelte motiver. Fem blev sprunget over. Kål blev accepteret som gruppe for hvidkål. To negative kontroller gav ingen forslag. De 20 butiksfotos her er netop de tidligere sete fotos, som er udeladt fra hovedmålingen. De øvrige billeder kom fra Wikimedia Commons.

I fire udviklingsfotos af åbne køleskabe med flere varer gav den endelige hyldeanalyse følgende forslag. Områderne er omtrentlige. Et navn kan være på det rigtige billede, men pege på en anden vare.

| Foto | Foreslåede varegrupper |
|---|---|
| Hylde med kartoner og emballage | Yoghurt og mælk |
| Åbent køleskab med flasker, grønt og frugt | Æble og tomat |
| Hylde med grønt, mælk og juice | Mælk, squash og citron |
| Frugtskuffe | Citron |

Mindst én varegruppe på hvert billede passede til den forudgående liste over synlige varer. Der var også fejl. Eksempelvis var der ingen tydelige æbler på andet foto, og på det tredje pegede mælkeforslaget på en flaske juice. Mange ingredienser blev overset. Billederne blev anvendt under udviklingen, og prøven er for lille til at give et pålideligt procenttal for hele køleskabe. To negative kontrolfotos gav ingen forslag i hyldetilstand.

## Ydelse

I en lokal sammenligning af version 1.0.1 og 1.1.0 brugte vi 144 opskrifter og 36 lagervarer. Hver version fik en opvarmning og to serier på fem målinger. Medianerne gælder kun beregningerne i Node.js 24.

| Opgave | Før | Nu |
|---|---:|---:|
| Otte søgninger med indeks | 254,3 ms | 72,5 ms |
| Lagermatch af 144 opskrifter | 945,8 ms | 113,3 ms |
| Ugeplan med én låst dag | 2.103,0 ms | 177,1 ms |

Gentagne lokale tekstscanninger tog samlet ca. 15 % kortere tid i to sammenligninger med 16 gentagelser pr. version. Første scanning blev ikke entydigt hurtigere. Fem af otte små testlinjer blev læst korrekt mod før tre. Kontrollér især enheder som dl og ml.

På fire køleskabsfotos faldt medianen for selve [YOLO11n-detektoren](https://huggingface.co/BeimingJingli/smart-fridge-yolo11n) fra 1.083 ms ved 640 pixels til 314 ms ved 384 pixels. Dette er én opvarmet CPU-beregning per foto, uden den øvrige analyse. Den mindre model mistede også et fund. Valget prioriterer hastighed. Hele browserforløbet kan tage væsentligt længere på en travl maskine, særligt første gang og ved flere motiver. Allerede undersøgte billeder kan genbruges i den åbne gennemgang.

## Kvalitetssikring

Edge er afprøvet med isolerede profiler og simuleret berøring. Der er ingen test på fysisk Samsung- eller Android-udstyr. 340 layoutkontroller af 34 hovedvisninger i fem bredder og lyst/mørkt tema bestod. Søgning blev også afprøvet med 200 % tekst. De nye scanningsforløb dækker valg, genbrug, fravalg, markeringer, mængde, opbevaring, lagring og genindlæsning. Tekstscanning, PDF, redigering og synkroniseringskonflikter er afprøvet med prøvedata. Synkronisering blev kontrolleret mod en lokal testtjeneste. Brugerens køkkenkode og private indhold blev ikke brugt.

55 automatiske kodeprøver dækker blandt andet validering af modeldata, positioner, dubletter, usikre mængder, planlægning, indkøb, backup, dataadgang og synkronisering.

Se [træning, versioner og prøvekommandoer](training/README.md).

