// An original great-white-pelican character. Local -Z faces the front wheel; dimensions are metres.
const ivory = "#f7f0df", pearl = "#e4e7df", silver = "#b4c2c5", slate = "#546776";
const flight = "#394955", amber = "#e6a34c", footOrange = "#da9050", coral = "#ce7864";
export const pelicanBones = {thigh: .219, shin: .350, ankle: .293, upperWing: .297, forewing: .455};

export function buildPelicanModel({root, joint, egg, loft, rod, shell, bake}) {
  const silhouette = (part,color,rings,along="z") => loft(part,color,rings,along,3);
  const body = joint(root,"覆羽与尾羽");
  const head = joint(body,"长喙与白冠",0,1.954,-.265);
  const pouch = joint(head,"伸缩喉囊");

  // A high breast flows into a narrow nape and broad, low scapulars above the saddle.
  silhouette(body,ivory,[
    [0,1.30,-.327,.066,.091],[0,1.265,-.244,.218,.245],
    [0,1.215,-.045,.303,.286],[0,1.226,.16,.332,.307],
    [0,1.267,.37,.289,.258],[0,1.316,.54,.209,.166],
    [0,1.34,.68,.08,.06],[0,1.35,.72,.012,.01],
  ]);
  silhouette(body,ivory,[
    [0,1.19,-.06,.206,.222],[0,1.32,-.092,.222,.23],[0,1.425,-.115,.177,.182],
    [0,1.54,-.091,.132,.14],[0,1.645,-.048,.106,.115],
    [0,1.738,-.048,.104,.113],[0,1.827,-.087,.115,.133],
    [0,1.90,-.163,.124,.155],[0,1.956,-.245,.109,.115],
  ],"y");
  for (const side of [-1,1]) {
    // The folded back stays pale. Its feather tips point aft while the two live wings reach forward.
    for (let i=0;i<3;i++) {
      const x=side*(.238-.035*i), h=1.244+.058*i;
      silhouette(body,["#9aabb0","#ccd6d4",pearl][i],[
        [x*.76,h+.05,-.005,.046,.074],[x,h+.068,.19,.074,.119],
        [x*.98,h+.075,.39,.071,.107],[x*.84,h+.043,.52,.043,.060],
        [x*.64,h+.016,.65-i*.016,.014,.021],[x*.60,h-.018,.706-i*.023,.004,.005],
      ]);
    }
    loft(body,pearl,[
      [side*.20,1.44,.11,.07,.055],[side*.201,1.473,.28,.075,.065],
      [side*.16,1.457,.451,.062,.051],[side*.084,1.40,.632,.008,.009],
    ]);
  }
  for(let i=-1;i<=1;i++) {
    loft(body,i ? silver : pearl,[
      [i*.054,1.31,.43,.072,.045],[i*.06,1.345,.58,.08,.048],
      [i*.068,1.335,.71,.064,.032],[i*.08,1.295,.816-Math.abs(i)*.035,.008,.008],
    ]);
  }

  silhouette(head,ivory,[
    [0,-.006,-.237,.042,.046],[0,.026,-.173,.128,.11],[0,.029,-.082,.167,.152],
    [0,.029,.024,.174,.166],[0,.042,.12,.145,.14],[0,.066,.19,.087,.08],
    [0,.092,.223,.024,.022],
  ]);
  // The swept crest continues the skull line and tapers into two pointed feather tips.
  for(const side of [-1,1]) {
    loft(head,side<0 ? pearl : ivory,[
      [side*.042,.127,.055,.063,.043],[side*.054,.157,.135,.063,.044],
      [side*.067,.161,.218,.039,.032],[side*.076,.135,.302-(side+1)*.025,.005,.006],
    ]);
  }

  // A rigid, flattened upper bill and the deep elastic pouch have separate silhouettes and pivots.
  silhouette(pouch,"#edb65f",[
    [0,-.044,.004,.071,.052],[0,-.084,-.109,.139,.095],
    [0,-.128,-.245,.15,.134],[0,-.142,-.386,.135,.133],
    [0,-.123,-.534,.108,.102],[0,-.109,-.648,.078,.067],
    [0,-.083,-.74,.046,.034],[0,-.071,-.795,.012,.013],
  ]);
  for(const side of [-1,1]) {
    silhouette(pouch,"#daa153",[
      [side*.112,-.108,-.082,.004,.005],[side*.145,-.14,-.23,.006,.007],
      [side*.136,-.159,-.361,.006,.007],[side*.113,-.148,-.486,.006,.007],
      [side*.074,-.127,-.615,.002,.003],
    ]);
  }
  silhouette(head,"#dcc4b5",[
    [0,.016,-.101,.113,.052],[0,.024,-.19,.153,.05],
    [0,.012,-.313,.135,.04],[0,-.006,-.523,.10,.03],
    [0,-.032,-.685,.064,.022],[0,-.051,-.779,.029,.018],
    [0,-.064,-.805,.013,.013],
  ]);
  for(const side of [-1,1]) {
    loft(head,"#955e51",[
      [side*.115,-.021,-.13,.013,.008],[side*.148,-.021,-.193,.011,.009],
      [side*.132,-.027,-.314,.009,.008],[side*.097,-.035,-.52,.007,.007],
      [side*.061,-.05,-.68,.006,.006],[side*.019,-.064,-.785,.004,.005],
    ]);
  }
  loft(head,"#d58e79",[
    [0,.067,-.172,.023,.011],[0,.052,-.31,.025,.01],
    [0,.021,-.53,.017,.008],[0,-.01,-.69,.01,.006],[0,-.039,-.772,.004,.003],
  ]);
  silhouette(head,coral,[
    [0,-.051,-.752,.03,.018],[0,-.064,-.79,.031,.019],
    [0,-.086,-.808,.02,.019],[0,-.107,-.81,.009,.01],
  ]);

  const eyes=[];
  for(const side of [-1,1]) {
    // The pink facial patch reaches the hinge of the bill. Keep the far eye on its own cheek.
    loft(head,"#e8a895",[
      [side*.142,.049,.014,.029,.052],[side*.144,.061,-.053,.039,.072],
      [side*.136,.043,-.116,.045,.062],[side*.123,.023,-.18,.023,.035],
      [side*.113,.006,-.216,.007,.012],
    ]);
    const eye=joint(head,"眼睑"+side,side*.171,.064,-.079);
    egg(eye,"#74594f",side*.004,0,0,.02,.046,.049);
    egg(eye,"#efd4a2",side*.018,.001,-.001,.017,.037,.039);
    egg(eye,"#283947",side*.03,.002,-.009,.011,.027,.026);
    egg(eye,"#fff9e5",side*.039,.013,-.018,.005,.008,.008);
    eyes.push(eye);
    egg(head,"#987d6b",side*.077,.046,-.28,.009,.004,.023,-.12);
  }

  const scarfRed="#be4a3e";
  loft(body,scarfRed,[
    [0,1.563,-.077,.136,.146],[0,1.582,-.065,.145,.149],
    [0,1.618,-.057,.137,.142],[0,1.646,-.051,.119,.124],
  ],"y");
  egg(body,"#9d413b",.083,1.605,.068,.065,.05,.064,0,0,-.34);
  const scarf=joint(body,"领巾末端",.081,1.61,.078);
  loft(scarf,scarfRed,[
    [0,0,0,.044,.035],[.032,-.025,.094,.063,.026],[.077,-.063,.207,.054,.025],
    [.103,-.047,.313,.048,.019],[.116,-.021,.405,.007,.007],
  ]);
  loft(scarf,"#a83e38",[
    [-.018,-.015,.014,.033,.022],[-.015,-.082,.107,.043,.019],
    [.002,-.105,.171,.037,.015],[.016,-.096,.232,.005,.005],
  ]);

  const sides=[];
  for(const side of [-1,1]) {
    const thigh=joint(root,"腿根"+side), shin=joint(root,"膝"+side);
    const ankle=joint(root,"跗关节"+side), foot=joint(root,"踏板上的脚蹼"+side);
    loft(thigh,pearl,[
      [0,-.046,0,.097,.11],[0,.035,0,.11,.119],[0,.111,.002,.095,.096],
      [0,.166,.007,.06,.066],[0,.191,.015,.033,.039],
    ],"y");
    rod(thigh,footOrange,[0,.142,0],[0,pelicanBones.thigh,0],.032);
    loft(shin,footOrange,[
      [0,-.018,0,.037,.036],[0,.029,0,.048,.049],[0,.089,0,.045,.042],
      [0,.18,0,.032,.034],[0,.307,0,.022,.027],[0,pelicanBones.shin,0,.028,.028],
    ],"y");
    loft(ankle,"#d89759",[
      [0,-.021,0,.022,.025],[0,.013,0,.036,.043],[0,.046,0,.026,.029],
      [0,.217,0,.021,.023],[0,pelicanBones.ankle,0,.028,.026],
    ],"y");
    // All four toes meet one web; the notches and arched instep read in both side and rear views.
    const rim=[[0,.077],[.034,.049],[.064,.058],[.049,.017],[.068,-.094],
      [.094,-.145],[.073,-.149],[.037,-.13],[.012,-.188],[-.001,-.194],
      [-.034,-.145],[-.079,-.16],[-.09,-.145],[-.056,-.062],[-.042,.022],[-.027,.054]];
    shell(foot,amber,rim.map(([x,z])=>[side*x,.012,z]),[0,.06,.015],[0,0,-.035]);
    for(const [x,z] of [[.083,-.142],[.001,-.179],[-.075,-.15],[.05,.047]])
      rod(foot,"#ecb46c",[side*x*.20,.049,-.001],[side*x,.017,z],.005);

    const shoulder=joint(root,"肩翼"+side), elbow=joint(root,"翼肘"+side), hand=joint(root,"握把处翼尖"+side);
    silhouette(shoulder,ivory,[
      [0,-.069,0,.08,.085],[0,.015,0,.109,.127],[side*.006,.111,0,.12,.128],
      [side*.018,.207,.009,.093,.101],[side*.024,.275,.013,.064,.078],
      [side*.015,pelicanBones.upperWing,.002,.048,.055],
    ],"y");
    silhouette(elbow,"#c3ced0",[
      [0,-.055,0,.057,.067],[side*.008,.027,0,.089,.097],
      [side*.014,.12,0,.088,.091],[side*.009,.213,.001,.063,.061],[side*.013,.282,.007,.036,.035],[side*.019,.319,.011,.012,.014],
    ],"y");
    for(let i=0;i<3;i++){
      const x=side*((i-1)*.036+.02), tip=pelicanBones.forewing-.030*i;
      silhouette(elbow,[flight,slate,"#91a1a8"][i],[
        [x*.47,.084,.006,.043,.047],[x*.72,.175,.006,.05,.053],
        [x,.265,.004,.043,.044],[x*1.07,tip-.056,0,.026,.031],[x*.93,tip,-.006,.007,.009],
      ],"y");
    }
    // Short flexible tips curl over the grip, which is the wrist's physical target.
    for(const i of [-1,1]) loft(hand,slate,[
      [side*i*.019,.022,.048,.027,.018],[side*i*.023,.032,.006,.031,.019],
      [side*i*.027,.012,-.032,.024,.016],[side*i*.028,-.013,-.05,.01,.01],
    ]);
    sides.push({side,thigh,shin,ankle,foot,shoulder,elbow,hand});
  }
  bake();
  return {body,head,pouch,eyes,scarf,sides};
}
