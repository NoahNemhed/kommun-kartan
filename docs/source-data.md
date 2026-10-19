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
