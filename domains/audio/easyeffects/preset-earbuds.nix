let
  frequencies = [
    22.40
    27.80
    34.51
    42.82
    53.14
    65.95
    81.83
    101.55
    126.00
    156.38
    194.06
    240.81
    298.834
    370.834
    460.182
    571.057
    708.647
    879.387
    1091.26
    1354.19
    1680.47
    2085.35
    2587.79
    3211.29
    3985.01
    4945.15
    6136.63
    7615.17
    9449.96
    11726.8
    14552.2
    18058.4
  ];

  gains = [
    (-1.0)
    (-1.0)
    (-0.5)
    0.0
    0.0
    0.0
    0.5
    2.0
    2.0
    1.5
    1.5
    1.0
    1.0
    0.5
    0.5
    (-0.5)
    (-1.0)
    (-1.0)
    (-1.5)
    (-1.0)
    (-0.5)
    1.0
    1.5
    2.0
    1.5
    0.5
    0.0
    0.0
    0.5
    0.5
    0.5
    1.0
  ];

  mkBand = i: {
    type = "Bell";
    mode = "RLC (BT)";
    slope = "x1";
    solo = false;
    mute = false;
    gain = builtins.elemAt gains i;
    frequency = builtins.elemAt frequencies i;
    q = 4.36;
    width = 4.0;
  };

  bands = builtins.listToAttrs (
    builtins.genList (i: {
      name = "band${toString i}";
      value = mkBand i;
    }) 32
  );
in
{
  blocklist = [ ];

  plugins_order = [
    "equalizer#0"
    "limiter#0"
  ];

  "equalizer#0" = {
    bypass = false;
    input-gain = 1.0;
    output-gain = 0.0;
    mode = "IIR";
    decramp = "Off";
    split-channels = false;
    balance = 0.0;
    pitch-left = 0.0;
    pitch-right = 0.0;
    num-bands = 32;
    left = bands;
    right = bands;
  };

  "limiter#0" = {
    bypass = false;
    input-gain = 0.0;
    output-gain = 0.0;
    mode = "Herm Thin";
    oversampling = "None";
    dithering = "None";
    sidechain-type = "Internal";
    lookahead = 5.0;
    attack = 5.0;
    release = 20.0;
    threshold = -1.0;
    sidechain-preamp = 0.0;
    stereo-link = 100.0;
    alr-attack = 5.0;
    alr-release = 50.0;
    alr-knee = 0.0;
    alr-knee-smooth = -5.0;
    alr = false;
    gain-boost = true;
    input-to-sidechain = -80.01;
    input-to-link = -80.01;
    sidechain-to-input = -80.01;
    sidechain-to-link = -80.01;
    link-to-input = -80.01;
    link-to-sidechain = -80.01;
  };
}
