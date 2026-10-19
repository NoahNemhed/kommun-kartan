# Källdata

Appen läser `app/src/main/assets/municipality_sources.json` offline, på samma sätt
som indexpoängen. Inga verifierade kommunkällor finns i repositoryt; listan är
därför tom. Lägg endast till granskade uppgifter. Indexpoäng är inte evidens.

Schema version 1 har en `sources`-lista. Varje post behöver ett permanent, unikt
`id` och en fyrsiffrig `municipalityCode` som matchar kommunregistret. Behåll ID
vid metadataändringar och omsortering. Valfria fält är `title`, `type`,
`publicationDate` (fullständigt ISO-datum, ÅÅÅÅ-MM-DD) och `url`.
Saknade värden lämnas som null eller utelämnas. Typ återger dataleverantörens
klassificering; ingen källtaxonomi har definierats i befintlig data.

Tester använder uttryckligen syntetiska poster. Dessa ska inte kopieras till
produktionsfilen. Källskärmen är en Compose-skärm; kommun- och detaljnavigering
kopplas in i senare beroendegrenar.

`criterionIds` är en valfri lista av befintliga kriterienummer ("01"–"05").
Ange endast uttryckligen verifierade samband. Flera kriterier kan anges.
Tom lista betyder att koppling saknas, inte att kriterierna är uppfyllda.
Okända ID:n visas som en ofullständig koppling och tilldelas aldrig ett kriterium.
Kriteriernas namn, beskrivningar och poäng delas med metodikskärmen.

`evidence` och `snippet` är valfria textfält för granskad evidens respektive
källutdrag. De visas som vanlig, markerbar text och tolkas aldrig som HTML.
Lägg inte till sammanfattningar eller citat som saknar verifierat underlag.

## Androidnavigering

Direktlänk till listan: `kommunkartan://kommuner/1280/kallor`.
Detalj: samma adress följd av `/` och ett URI-kodat permanent käll-ID.
Appen validerar kommun och käll-ID tillsammans. Okända ID:n visar ett fel med
återgång till rätt lista. Vald källa och listans rullningsläge sparas över
Androids tillståndsåterställning. Androids bakåtnavigering ersätter webbläsarens
historik; listan kan öppnas igen och en källa väljas på nytt.

Kommunanalysen nås från vald kommun på kartan eller från en namnsökning.
"Visa källor" finns en gång i analysens kort för verifieringsunderlag och
fungerar även vid noll källor. Listans återlänk och Androids bakåtknapp återgår
till samma kommun. Inläsningsfel visas separat från en tom datamängd.

## Verifiering och kvarstående Jira-underlag

Kör med Android Studios JBR: `gradlew.bat :app:testDebugUnitTest :app:assembleDebug
:app:lintDebug :app:connectedDebugAndroidTest` (ansluten emulator krävs).
Emulatortesterna täcker Malmö och Lund med kontrollerade testposter, Bjuv utan
källor, originalkällans browser-intent, tillståndsåterställning och alla 33
kommuners registrerade koder. Testerna tillför inga produktionsposter.

AP-35–AP-45 behöver fortfarande verifierade källtitlar, typer, datum, URL:er,
evidens och uttryckliga kriteriesamband från dataägaren för granskning mot
verkliga kommunala dokument. Det är ett datakompletteringsbehov, inte ett
skäl att skapa påhittade underlag. Browser-intent verifieras i test utan att
hämta externa testdokument. Manuell granskning av riktiga dokument återstår.

Appen har en karta och metodik. Fliken Kommuner visar i befintlig kod samma
karta; någon separat native rankningsskärm ingår inte i dessa källärenden.
UI-referensen är användarens `kommunkartan-mockup`; den är inte en datakälla.

## Demonstration i debugbyggen

På användarens begäran finns fyra tydligt märkta, fiktiva källor i
`app/src/debug/assets/municipality_sources.json`: två för Malmö och två för Lund.
Androids debugvariant ersätter huvudfilen med denna demoasset. Releasevarianten
använder fortfarande den tomma huvudfilen; demoposterna levereras inte i release.
Fältet `demo: true` visar en synlig varning både i listan och i källdetaljer.
Datum, utdrag och kriteriesamband är påhittade UI-exempel. Alla exempellänkar
går till example.org. Den andra Lund-posten visar saknade metadata; Bjuv är
fortfarande ett exempel på en kommun utan källor.

Öppna appen i debugläge, sök Malmö eller Lund, välj kommunen och tryck
"Visa källor" och därefter "Visa källdetaljer".
