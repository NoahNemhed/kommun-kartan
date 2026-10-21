# Kommunanalys enligt mockupen

Den native skärmen återger kommunanalysen i användarens lokala
`kommunkartan-mockup`: kommunväljare, kod/namn/nivå, färgad totalpoäng,
fyra statistikfält, sammanfattning, fem kriterier med status och poängstaplar,
grannjämförelse, verifieringsunderlag och föregående/nästa kommun.
Bottenmenyn använder referensens tre konturikoner. Samma Inter- och IBM Plex
Mono-familjer är inbäddade som statiska TTF-filer för stöd från Android API 24.
Deras OFL-licenser ligger i `assets/font_licenses`.

## Data

- Totalpoäng och kommunregister kommer från den befintliga scorefilen.
- Rang och snitt beräknas från hela registret; Malmö får rang 1, snitt 44 och
  differens +44 med nuvarande data.
- Grannar beräknas från befintlig GeoJSON med mockupens regel: minst två delade
  gränspunkter, avrundade till fem decimaler. Detta är inte en ny extern datakälla.
- `src/debug/assets/municipality_criteria.json` innehåller uttryckligen märkta
  demopoäng för alla 33 kommuner. De återger mockupens demonstrationsfördelning.
  Malmös värden är 13/15, 16/20, 19/25, 20/20 och 20/20.
- `src/main/assets/municipality_criteria.json` är tom. Releasebyggen får inga
  konstruerade kriteriepoäng. Vid saknat underlag visas Saknas och –/max,
  och ingen påhittad starkaste/svagaste dimension visas i sammanfattningen.
- Demopoäng är inte källrelationer eller verifierad evidens. Källregistreringen
  är fortsatt separat och använder endast uttryckliga samband.

## Verifiering

`MunicipalityAnalysisTest` testar beräkningar, validering och saknade värden.
`MunicipalityAnalysisUiTest` testar mockupens värden, kommunväljaren, saknade
poäng och åtkomst till källknappen vid 160 procent textstorlek. UI-testet kan
spara `analysis-preview.png` i appens externa testkatalog för visuell jämförelse.
Statistikkorten blir två kolumner vid smala skärmar/stor text och kriteriernas
status/poäng flyttas till en egen rad vid stor text.

Bygg och kontrollera med Android Studios JBR:

```powershell
.\gradlew.bat :app:testDebugUnitTest :app:assembleDebug :app:assembleDebugAndroidTest :app:lintDebug :app:mergeReleaseAssets
```

En native Android-skärm har systemfält och plattformens textrendering. Den
visuella jämförelsen gäller appens layout, typografi, färger och komponenter;
ingen numerisk pixelperfekt likhet mellan browser och Android påstås.
