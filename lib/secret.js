// "The Secret": 90 affirmations for Astaara Pass holders, written the Neville Goddard way:
// present tense, as if already true ("living in the end"), felt rather than wished for, closing
// in gratitude ("Thank you… It is done."). Each topic also has a short imaginal scene, the
// moment that would only happen once the wish is fulfilled, to feel while repeating.
// Practised as 3 times in the morning, 6 in the evening and 9 at night, for 21 days.

export const SECRET_TOPICS = [
  {
    key: 'business', title: 'Business success', icon: '📈', blurb: 'Customers, growth and deals that come easily',
    scene: 'A friend calls and says, "I heard your business is booming!" Feel the pride in your chest as you laugh and say, "Yes, it really is."',
    lines: [
      'My business grows effortlessly; every day brings new customers who love what I offer.',
      'Money flows into my business from expected and unexpected sources.',
      'I am the person who builds a thriving, profitable business.',
      'My products sell out, and my customers tell everyone about me.',
      'Every decision I make is wise, timely and profitable.',
      'I attract the right partners, the right team and the right opportunities.',
      'My revenue doubles with ease, and I carry success gracefully.',
      'Doors open for me; clients, investors and mentors seek me out.',
      'I look at what I have built and feel proud, grateful and at peace.',
      'Thank you: my business is a blessing to me and to everyone it touches. It is done.',
    ],
  },
  {
    key: 'beauty', title: 'Beauty', icon: '🌸', blurb: 'Glow, confidence and being admired',
    scene: 'Someone stops you and says, "You are glowing. What is your secret?" Feel yourself smile, a little shy and completely sure.',
    lines: [
      'I am radiant; my skin glows with health and light.',
      'Every day, in every way, I am becoming more beautiful.',
      'People notice my glow and ask me what my secret is.',
      'I love what I see in the mirror, and the mirror loves me back.',
      'My face is calm, my eyes are bright and my smile is magnetic.',
      'My body is healthy, graceful and beautiful, exactly as I desire.',
      'My hair is thick, shining and full of life.',
      'My beauty flows from my inner peace, and it shows on my face.',
      'I walk into every room and feel admired.',
      'Thank you: I am the most beautiful version of myself, now. It is done.',
    ],
  },
  {
    key: 'love', title: 'Love', icon: '💞', blurb: 'Being chosen, cherished and adored',
    scene: 'Feel their head resting on your shoulder at the end of a long day. Hear them whisper, "I am so lucky I have you."',
    lines: [
      'I am deeply loved, cherished and chosen.',
      'My person adores me and shows it every single day.',
      'I feel their hand in mine; being together feels so natural.',
      'Love comes to me easily, and it stays.',
      'I am worthy of a love that is loyal, kind and passionate.',
      'Our bond grows sweeter and stronger every day.',
      'They think of me, they miss me and they reach out to me.',
      'I give love freely, and it returns to me multiplied.',
      'I hear the words I longed for: "I love you, and I am never letting you go."',
      'Thank you: my love life is beautiful, exactly as I imagined. It is done.',
    ],
  },
  {
    key: 'money', title: 'Money', icon: '💰', blurb: 'Abundance, savings and never worrying again',
    scene: 'You open your banking app and see the exact balance you want. Feel your shoulders drop as the relief washes over you.',
    lines: [
      'I am a money magnet; money comes to me easily and often.',
      'My bank balance grows every single day.',
      'I have more than enough, and I share it with joy.',
      'Money flows to me from expected and unexpected sources.',
      'I pay every bill with ease and still have plenty left over.',
      'I am financially free; I live the life I want without worry.',
      'Wealth is natural to me; it is who I am.',
      'Every rupee I spend comes back to me multiplied.',
      'I check my account and smile: it is more than I asked for.',
      'Thank you: I am rich in every sense of the word. It is done.',
    ],
  },
  {
    key: 'luck', title: 'Luck', icon: '🍀', blurb: 'Right place, right time, every time',
    scene: 'Your best friend shakes their head and laughs, "You are honestly the luckiest person I know." Feel how true it is.',
    lines: [
      'I am lucky; things always work out for me.',
      'The right people and the right chances find me at the right time.',
      'Life is always conspiring in my favour.',
      'I am in the right place at the right time, every time.',
      'Good news finds me every day.',
      'I win; every door I knock on opens.',
      'Beautiful coincidences line up for me.',
      'Everything I touch turns to good fortune.',
      'People say, "You are so lucky!" and I smile, because I know I am.',
      'Thank you: good luck follows me everywhere I go. It is done.',
    ],
  },
  {
    key: 'fame', title: 'Fame', icon: '🌟', blurb: 'Recognition, followers and opportunities',
    scene: 'A stranger stops you, eyes wide: "Wait, are you…? I love your work!" Feel the warmth of being recognised.',
    lines: [
      'I am known, loved and respected for my gifts.',
      'My work reaches millions and touches their hearts.',
      'People recognise me and are excited to meet me.',
      'My following grows every day with people who truly value me.',
      'Brands, media and opportunities come looking for me.',
      'My name stands for excellence and inspiration.',
      'I hold recognition with grace, humility and joy.',
      'My voice matters, and the world is listening.',
      'I see my name in lights, and I feel at home there.',
      'Thank you: I am celebrated for being exactly who I am. It is done.',
    ],
  },
  {
    key: 'evil-eye', title: 'Removing evil eye', icon: '🧿', blurb: 'Nazar, envy and heaviness lifted',
    scene: 'Feel a warm golden light around you and your home, like a dome no envy can cross. Breathe out, and feel how light you are.',
    lines: [
      'I am surrounded by divine light; no envy can touch me.',
      'Every negative glance turns into a blessing before it reaches me.',
      'My home, my health and my happiness are protected at all times.',
      'I release all nazar, jealousy and ill will; they have no power over me.',
      'My aura is strong, bright and sealed in protection.',
      'Only love and good wishes can enter my life.',
      'The more I am seen, the more I am blessed.',
      'My family is safe, shielded and at peace.',
      'I am cleansed; any heaviness leaves me now, and I feel light.',
      'Thank you: I am fully protected, today and always. It is done.',
    ],
  },
  {
    key: 'job', title: 'Get a new job', icon: '💼', blurb: 'The offer letter with your name on it',
    scene: 'Your phone buzzes: "Congratulations! When can you join?" Feel your heart leap as you read it a second time.',
    lines: [
      'I am now working in the job I love, with people I respect.',
      'My new role pays me generously and makes me proud.',
      'Companies want me; offers come to me easily.',
      'I walk into every interview calm, confident and already chosen.',
      'My skills are seen, valued and rewarded.',
      'I hear the words, "Congratulations, the job is yours."',
      'I sign my offer letter with a big smile.',
      'My new workplace feels like home from the first day.',
      'My career moves forward every single month.',
      'Thank you: I have the perfect job for me, right now. It is done.',
    ],
  },
  {
    key: 'gadget', title: 'Get a desired gadget', icon: '📱', blurb: 'The phone, laptop or dream device, yours',
    scene: 'Feel the weight of your new {gadget} in your hands, the smooth finish, the moment it switches on for the first time.',
    lines: [
      'My new {gadget} is already mine; I hold it in my hands.',
      'I unbox my {gadget} and feel the thrill of it being mine.',
      'My {gadget} comes to me easily, at the perfect time and the perfect price.',
      'I use my {gadget} every day and love every feature.',
      'The money for my {gadget} arrives effortlessly.',
      'I deserve beautiful things, and they find their way to me.',
      'I show my {gadget} to my friends and they are so happy for me.',
      'Owning my {gadget} feels so natural; it was always meant to be mine.',
      'I hear my {gadget} switch on, and I smile.',
      'Thank you: my dream {gadget} is mine. It is done.',
    ],
  },
];

/** Pass holders get everything; others see each topic with only its first affirmation. */
export function secretFor(premium) {
  return SECRET_TOPICS.map(({ lines, scene, ...t }) => (premium
    ? { ...t, scene, lines }
    : { ...t, sample: lines[0], locked: lines.length - 1 }));
}
