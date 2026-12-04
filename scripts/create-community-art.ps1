# Original TROJAN illustrations. Writes SVG text only; no renderer, image API or external assets.
$ErrorActionPreference='Stop'
$artDirectory=Join-Path $PSScriptRoot '../public/food/illustrations'
New-Item -ItemType Directory -Force -Path $artDirectory|Out-Null
$glassFill='url(#glass)'
function Make-Tumbler([string]$color,[bool]$bubbles=$false){
  $bubbleArt=if($bubbles){'<g fill="#fff7de" opacity=".8"><circle cx="301" cy="150" r="3"/><circle cx="334" cy="170" r="4"/><circle cx="312" cy="200" r="2"/><circle cx="345" cy="136" r="2"/></g>'}else{''}
  return @"
<path d="M260 67H380L365 246Q320 261 275 246Z" fill="$glassFill" stroke="#8aaba4" stroke-width="3"/>
<path d="M269 121H371L358 237Q320 250 282 237Z" fill="$color" opacity=".87"/>
<ellipse cx="320" cy="121" rx="51" ry="7" fill="$color"/>
$bubbleArt<path d="M278 85L291 225M362 82L350 226" fill="none" stroke="white" stroke-width="6" opacity=".65" stroke-linecap="round"/>
<ellipse cx="320" cy="67" rx="60" ry="8" fill="none" stroke="#9ab4ab" stroke-width="3"/>
"@
}
function Make-Cup([string]$color,[string]$cupColor,[string]$extra=''){
  return @"
<ellipse cx="317" cy="253" rx="122" ry="18" fill="#d5d8c8"/><ellipse cx="317" cy="248" rx="110" ry="15" fill="#fffdf8" stroke="#bfcbbd" stroke-width="2"/>
<path d="M383 142C462 124 462 215 389 210" fill="none" stroke="#a6b8ac" stroke-width="20"/><path d="M383 142C453 131 452 205 389 200" fill="none" stroke="#fffdf8" stroke-width="13"/>
<path d="M235 125H389V205Q386 246 312 247Q240 243 235 205Z" fill="$cupColor" stroke="#a6b8ac" stroke-width="3"/>
<ellipse cx="312" cy="125" rx="77" ry="20" fill="#fffdf8" stroke="#a6b8ac" stroke-width="3"/><ellipse cx="312" cy="127" rx="66" ry="14" fill="$color"/>
<path d="M275 88C255 67 292 57 275 35M312 88C293 65 331 55 314 32M350 86C332 65 365 57 352 39" stroke="#9baa94" stroke-width="3" fill="none" opacity=".7" stroke-linecap="round"/>
$extra
"@
}
function Make-Wine([string]$color,[bool]$flute=$false,[bool]$bubbles=$false){
  $body=if($flute){'<path d="M288 44H352L349 150Q349 184 320 188Q291 184 291 150Z" fill="url(#glass)" stroke="#8aaba4" stroke-width="3"/>'}else{'<path d="M265 53H375L383 112Q390 169 320 181Q250 169 257 112Z" fill="url(#glass)" stroke="#8aaba4" stroke-width="3"/>'}
  $liquid=if($flute){"<path d=`"M294 92H346V150Q345 178 320 182Q295 178 294 150Z`" fill=`"$color`" opacity=`".85`"/>"}else{"<path d=`"M263 112H377Q383 159 320 174Q257 159 263 112Z`" fill=`"$color`" opacity=`".85`"/>"}
  $dots=if($bubbles){'<g fill="#fff9e6"><circle cx="310" cy="115" r="2"/><circle cx="330" cy="145" r="3"/><circle cx="315" cy="160" r="2"/><circle cx="334" cy="104" r="2"/></g>'}else{''}
  return "$body$liquid$dots<path d=`"M320 187V254M286 76L285 117`" fill=`"none`" stroke=`"#a2b8ab`" stroke-width=`"4`" stroke-linecap=`"round`"/><path d=`"M300 78L300 130`" stroke=`"white`" stroke-width=`"5`" opacity=`".8`" stroke-linecap=`"round`"/><ellipse cx=`"320`" cy=`"259`" rx=`"59`" ry=`"9`" fill=`"#fffdf8`" stroke=`"#a2b8ab`" stroke-width=`"3`"/>"
}
$art=@{}
$art['water']=@{label='Вода';shapes=(Make-Tumbler '#b8d7d1')}
$art['juice']=@{label='Плодов сок';shapes=(Make-Tumbler '#e7aa3b')+'<circle cx="420" cy="235" r="31" fill="#e8ab42"/><circle cx="420" cy="235" r="24" fill="#f5cb70"/><path d="M420 212V258M397 235H443M403 218L437 252M403 252L437 218" stroke="#fff0c8" stroke-width="3"/>'}
$art['soft-drink']=@{label='Безалкохолно';shapes=(Make-Tumbler '#8e4d32' $true)+'<g fill="#efeee3" opacity=".8"><path d="M286 125L309 127L306 148L283 146Z"/><path d="M332 135L354 130L359 150L337 155Z"/></g>'}
$art['sparkling-juice']=@{label='Пенлив сок за наздравица';shapes=(Make-Wine '#dca23e' $true $true)}
$art['tea']=@{label='Чай';shapes=(Make-Cup '#b47735' '#e3eadc' '<path d="M359 129L396 159L400 190" fill="none" stroke="#857a54" stroke-width="2"/><path d="M387 185H413V216H387Z" fill="#c6a363"/><path d="M394 198H405" stroke="#f9f0d7" stroke-width="2"/>')}
$art['coffee']=@{label='Кафе';shapes=(Make-Cup '#53372b' '#f7f4e9' '<g fill="#694331" stroke="#4e3025" stroke-width="2"><ellipse cx="187" cy="241" rx="12" ry="7" transform="rotate(-25 187 241)"/><ellipse cx="205" cy="265" rx="12" ry="7" transform="rotate(25 205 265)"/></g><path d="M181 246L193 236M197 262L212 269" stroke="#b78257" stroke-width="2"/>')}
$art['cocoa']=@{label='Какао с мляко';shapes=(Make-Cup '#94654a' '#d5dfc9' '<g fill="#ede4d3"><circle cx="287" cy="128" r="3"/><circle cx="318" cy="122" r="4"/><circle cx="336" cy="133" r="3"/></g><path d="M163 231H201V259H163Z" fill="#684737"/><path d="M182 232V258M164 245H200" stroke="#a17a5b" stroke-width="2"/>')}
$art['beer']=@{label='Бира';shapes='<path d="M379 112C453 99 453 212 379 211" fill="none" stroke="#98b1a3" stroke-width="17"/><path d="M252 92H385V235Q384 250 370 250H267Q252 250 252 235Z" fill="url(#glass)" stroke="#8aaba4" stroke-width="3"/><path d="M259 113H378V233Q378 242 368 242H269Q260 242 259 233Z" fill="#dea43a"/><g fill="#fffdf1" stroke="#e1e2d1" stroke-width="2"><circle cx="267" cy="94" r="22"/><circle cx="294" cy="85" r="25"/><circle cx="325" cy="88" r="24"/><circle cx="354" cy="87" r="22"/><circle cx="376" cy="96" r="20"/></g><path d="M277 124V223M357 126V222" stroke="#fff6d8" stroke-width="7" opacity=".5" stroke-linecap="round"/><g fill="#fff6d8" opacity=".8"><circle cx="301" cy="155" r="3"/><circle cx="333" cy="202" r="4"/><circle cx="320" cy="175" r="2"/></g>'}
$art['wine-red']=@{label='Червено вино';shapes=(Make-Wine '#8c3d4c')}
$art['wine-white']=@{label='Бяло вино';shapes=(Make-Wine '#d4bd65')}
$art['wine-rose']=@{label='Розе';shapes=(Make-Wine '#d99389')}
$art['sparkling-wine']=@{label='Пенливо вино';shapes=(Make-Wine '#d4bd65' $true $true)}
$rakiaGlass='<g transform="translate(55 86) scale(.67)">'+(Make-Wine '#e7d0a1')+'</g><path d="M366 66H397V109Q426 124 426 157V230Q426 245 411 245H352Q337 245 337 230V157Q337 124 366 109Z" fill="url(#glass)" stroke="#8aaba4" stroke-width="3"/><path d="M344 167H419V228Q419 237 408 237H355Q344 237 344 228Z" fill="#eadbb3"/><rect x="364" y="57" width="35" height="16" rx="4" fill="#a27c4c"/>'
$art['rakia-grape']=@{label='Гроздова ракия';shapes=$rakiaGlass+'<g fill="#7d9273"><circle cx="450" cy="215" r="12"/><circle cx="471" cy="215" r="12"/><circle cx="440" cy="233" r="12"/><circle cx="461" cy="235" r="12"/><circle cx="450" cy="253" r="11"/></g><path d="M461 201Q454 177 477 185" fill="none" stroke="#496344" stroke-width="4"/>'}
$art['rakia-plum']=@{label='Сливова ракия';shapes=$rakiaGlass+'<ellipse cx="446" cy="236" rx="20" ry="27" transform="rotate(-15 446 236)" fill="#685575"/><ellipse cx="476" cy="236" rx="20" ry="27" transform="rotate(20 476 236)" fill="#86718c"/><path d="M447 209Q450 193 464 198" stroke="#5d714c" stroke-width="4" fill="none"/>'}
$nuggets='<ellipse cx="317" cy="186" rx="179" ry="83" fill="#fffdf8" stroke="#bbc8b5" stroke-width="3"/><ellipse cx="317" cy="184" rx="151" ry="60" fill="#ececde"/>'
foreach($pos in @(@(217,150,-12),@(290,140,8),@(355,157,-15),@(239,199,17),@(313,201,-8),@(377,205,15))){$nuggets+="<g transform=`"translate($($pos[0]) $($pos[1])) rotate($($pos[2]))`"><path d=`"M-22-12Q-15-26 5-23L25-14Q37-5 25 14Q13 27-9 23L-26 11Q-36-2-22-12Z`" fill=`"#d6a048`" stroke=`"#b88234`" stroke-width=`"3`"/><path d=`"M-17-10Q-4-20 13-11`" fill=`"none`" stroke=`"#edc77c`" stroke-width=`"5`" stroke-linecap=`"round`"/><g fill=`"#b98436`"><circle cx=`"-10`" cy=`"8`" r=`"2`"/><circle cx=`"13`" cy=`"3`" r=`"2`"/><circle cx=`"0`" cy=`"-8`" r=`"2`"/></g></g>"}
$art['nuggets']=@{label='Пилешки хапки';shapes=$nuggets}
$art['unavailable']=@{label='Изображението временно не е достъпно';shapes='<ellipse cx="320" cy="174" rx="127" ry="83" fill="#fffdf8" stroke="#aebfa8" stroke-width="3"/><ellipse cx="320" cy="174" rx="93" ry="58" fill="none" stroke="#d5ddcc" stroke-width="2"/><path d="M164 109V245M153 109V155Q153 169 175 155V109M479 109V245M479 109Q456 137 479 171" stroke="#889d7a" stroke-width="5" fill="none" stroke-linecap="round"/>'}
foreach($entry in $art.GetEnumerator()){
  $safeLabel=[System.Net.WebUtility]::HtmlEncode($entry.Value.label)
  $svg=@"
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 320" width="640" height="320" role="img" aria-labelledby="title">
<title id="title">$safeLabel — илюстрация</title><defs><linearGradient id="paper" x2="1" y2="1"><stop stop-color="#f3f0e5"/><stop offset="1" stop-color="#e4eadc"/></linearGradient><linearGradient id="glass"><stop stop-color="#ffffff" stop-opacity=".6"/><stop offset=".6" stop-color="#e4efe7" stop-opacity=".2"/><stop offset="1" stop-color="#bed5c7" stop-opacity=".45"/></linearGradient></defs>
<path fill="url(#paper)" d="M0 0H640V320H0Z"/><circle cx="321" cy="143" r="120" fill="#fbf9f1" opacity=".7"/><ellipse cx="322" cy="270" rx="157" ry="12" fill="#345941" opacity=".09"/>
$($entry.Value.shapes)
<g stroke="#8f9e79" stroke-width="2" fill="none" opacity=".35"><path d="M41 320Q49 268 93 251M56 293Q40 272 32 274M66 279Q65 256 73 250M80 264Q91 267 105 260"/><path d="M601 0Q585 43 555 59M588 30Q607 34 614 28M575 45Q576 60 568 67"/></g></svg>
"@
  [System.IO.File]::WriteAllText((Join-Path $artDirectory ($entry.Key+'.svg')),$svg,[System.Text.UTF8Encoding]::new($false))
}
Write-Output "$($art.Count) original SVG illustrations written. No paid generation or rendering."
