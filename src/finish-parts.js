// The parts of the tool you can give another metal, dial or button, and what each wears until you do.
window.FINISH = {
  store: 'kodec-finish', button: '#metalBtn', stage: '.stage',
  parts: [
    { id: 'top', name: 'the top bar', el: '.nav', takes: ['metal', 'key'], wears: { metal: 'white', key: 'black' } },
    { id: 'left', name: 'the left panel', el: '.browser', takes: ['metal', 'dial', 'key'], wears: { metal: 'burnt', dial: 'black', key: 'black' } },
    { id: 'right', name: 'the effect chain', el: '.rack', takes: ['metal', 'dial', 'key'], wears: { metal: 'graphite', dial: 'white', key: 'black' } },
    { id: 'big', name: 'the big dial', el: '#master .ctl-box:first-child .knob', takes: ['dial'], wears: { dial: 'burnt' } },
  ],
};
