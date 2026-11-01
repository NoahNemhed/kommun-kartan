# Källdata

Appen hämtar kommunernas poäng, kriteriepoäng och källor från backendens
`GET /api/app/municipalities` med Retrofit (`data/remote/KommunkartanApi.kt`).
Backenden läser Gemini-klassificeringarna i Firestore (`classifications`) och
formaterar om dem till appens format. Adressen sätts vid bygget:
`-Pkommunkartan.apiBaseUrl=https://<tjänst>.onrender.com/`; standard är
`http://10.0.2.2:3000/`, alltså en lokal backend sedd från emulatorn.
Android 17 (API 37) blockerar lokala nätverksadresser som 10.0.2.2 för appar
som riktar sig mot SDK 37. Debugbygget deklarerar därför
`ACCESS_LOCAL_NETWORK` och frågar efter behörigheten vid start när backenden
ligger på det lokala nätverket; efter godkännande hämtas datan igen.

Svaret har `version` (1) och en lista `municipalities`. Varje kommun har
`municipalityCode`, `municipalityName`, `totalScore`, `points` per kriterium,
`criteria` och `sources`. `criteria` har per kriterium (`"01"`–`"05"`) bedömningens
`rationale` och `quotes`: citat som kontrollerats mot källans text, vart och ett med
`sourceId` för källan det kommer från. Appen visar dem under "Visa underlag" vid
varje kriterium; saknas fältet (äldre backend) visas ingen sådan del.

En kommun utan giltig `totalScore` har ingen poäng: den visas grå på kartan, med
"Poäng saknas" när den väljs, och sist i Kommuner-listan utan rang. Den räknas
aldrig som 0 och ingår inte i snitt, högst, lägst eller rangordning. Okända
kriterie-ID:n och omöjliga poäng visas som Saknas för det kriteriet. En felaktig
post får aldrig hela inläsningen att misslyckas. Varje källa har ett unikt `id` (kommunkod och resultat-ID) samt de
valfria fälten `title`, `type`, `publicationDate` (ÅÅÅÅ-MM-DD) och `url`.
Saknade värden är null. Typ är `Webbsida` eller `PDF-dokument`.

Tester använder syntetiska poster (`androidTest/.../TestData.kt`) och anropar
aldrig backenden.

`criterionIds` är en valfri lista av befintliga kriterienummer ("01"–"05").
Ange endast uttryckligen verifierade samband. Flera kriterier kan anges.
Tom lista betyder att koppling saknas, inte att kriterierna är uppfyllda.
Okända ID:n visas som en ofullständig koppling och tilldelas aldrig ett kriterium.
Kriteriernas namn, beskrivningar och poäng delas med metodikskärmen.

`evidence` är bedömningens motivering per kriterium och `snippet` ett citat
som kontrollerats mot källans text. De visas som vanlig, markerbar text och tolkas aldrig som HTML.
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
