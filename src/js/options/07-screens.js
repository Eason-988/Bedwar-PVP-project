  /* ------------------------------------------------------------------ screens */
  var SCREENS = {
    main: {
      title: 'Options',
      footer: 'done',
      build: function () {
        return slider('fov', 'FOV', 'Field of view. Normal is 70, Quake Pro is 110.', 'fov') +
          navBtn('skin', 'Skin Customization', 'Choose skin layers and load a skin file.') +
          navBtn('music', 'Music & Sounds', 'Adjust every audio channel.') +
          navBtn('video', 'Video Settings', 'Graphics, render distance and GUI scale.') +
          navBtn('controls', 'Controls', 'Mouse sensitivity and key bindings.') +
          navBtn('language', 'Language', 'Select the interface language.') +
          navBtn('chat', 'Chat Settings', 'Chat visibility, size and opacity.') +
          navBtn('packs', 'Resource Packs', 'Enable or disable built-in packs.') +
          navBtn('accessibility', 'Accessibility Settings', 'Motion, contrast, narration and blur.') +
          note('Settings save automatically on this device.');
      }
    },
    video: {
      title: 'Video Settings',
      footer: 'reset',
      build: function () {
        return section('Display') +
          slider('guiScale', 'GUI Scale', 'Scales this options menu like vanilla Minecraft.', 'gui') +
          slider('brightness', 'Brightness', 'Moody at 0%, Bright at 100%.') +
          optionBtn('graphics', 'Graphics', 'Fancy uses smooth lighting and shadows.') +
          fullscreenBtn() +
          section('Quality') +
          slider('renderDistance', 'Render Distance', 'Visible chunks before the fog closes in.') +
          optionBtn('particles', 'Particles', 'All, Decreased or Minimal particle density.') +
          optionBtn('smoothLighting', 'Smooth Lighting', 'Soften light across block faces.') +
          optionBtn('entityShadows', 'Entity Shadows', 'Cast real shadows from players and mobs.') +
          optionBtn('viewBobbing', 'View Bobbing', 'Camera and hand sway while walking.');
      }
    },
    music: {
      title: 'Music & Sounds',
      footer: 'reset',
      build: function () {
        return slider('masterVolume', 'Master Volume', 'Overall game volume.') +
          section('Music') +
          slider('musicVolume', 'Music', 'Background music volume.') +
          slider('ambientVolume', 'Ambient / Environment', 'Cave, wind and water ambience.') +
          slider('weatherVolume', 'Weather', 'Rain and thunder.') +
          section('Blocks & Creatures') +
          slider('blocksVolume', 'Blocks', 'Breaking, placing and footsteps.') +
          slider('hostileVolume', 'Hostile Creatures', 'Enemy mob sounds.') +
          slider('friendlyVolume', 'Friendly Creatures', 'Passive mob sounds.') +
          slider('playersVolume', 'Players', 'Hits, eating and other player sounds.') +
          section('Interface') +
          slider('uiVolume', 'UI', 'Button clicks and menu feedback.');
      }
    },
    controls: {
      title: 'Controls',
      footer: 'controls',
      build: function () {
        var conflicts = conflictActions();
        var html = slider('sensitivity', 'Sensitivity', 'Mouse and touch look sensitivity.') +
          optionBtn('invertMouse', 'Invert Mouse', 'Reverse vertical look.') +
          optionBtn('autoJump', 'Auto Jump', 'Step up one-block ledges automatically.') +
          section('Key Binds');
        if (conflicts.size) {
          html += note('Duplicate key bindings are highlighted in red. Bind one action per key.', true);
        }
        for (var a in KEY_ACTIONS) html += keyRow(a);
        return html;
      }
    },
    chat: {
      title: 'Chat Settings',
      footer: 'reset',
      build: function () {
        return optionBtn('chatVisibility', 'Chat', 'Shown, Commands Only or Hidden.') +
          slider('chatOpacity', 'Chat Opacity', 'How opaque the chat text is.') +
          slider('chatBackground', 'Text Background', 'Dark backing behind chat lines.') +
          slider('chatScale', 'Chat Scale', 'Size of chat text.') +
          slider('chatWidth', 'Chat Width', 'Width of the chat panel.') +
          slider('chatLineSpacing', 'Line Spacing', 'Vertical spacing between lines.') +
          section('Preview') +
          note('The chat log and its backing update live while you drag these sliders.');
      }
    },
    accessibility: {
      title: 'Accessibility Settings',
      footer: 'reset',
      build: function () {
        return slider('fovEffects', 'FOV Effects', 'Strength of field-of-view changes.') +
          slider('darknessPulse', 'Darkness Pulsing', 'Pulsing darkness in dark areas.') +
          slider('damageTilt', 'Damage Tilt', 'Camera shake when you take damage.') +
          section('Comfort') +
          optionBtn('viewBobbing', 'View Bobbing', 'Disable all walking camera sway.') +
          optionBtn('highContrast', 'High Contrast', 'Stronger text and button contrast.') +
          optionBtn('showSubtitles', 'Show Subtitles', 'Show sound event captions.') +
          optionBtn('narrator', 'Narrator', 'Off, All, Chat or System narration.') +
          section('Interface') +
          slider('guiScale', 'GUI Scale', 'Scale of menus and HUD.') +
          slider('menuBlur', 'Menu Background Blur', 'Blur strength behind this options menu.');
      }
    },
    skin: {
      title: 'Skin Customization',
      footer: 'done',
      build: function () {
        return note('Toggle the outer layers of your skin. Slim and classic skins are detected automatically.') +
          optionBtn('skinCape', 'Cape') +
          optionBtn('skinJacket', 'Jacket') +
          optionBtn('skinLeftSleeve', 'Left Sleeve') +
          optionBtn('skinRightSleeve', 'Right Sleeve') +
          optionBtn('skinLeftPants', 'Left Pants') +
          optionBtn('skinRightPants', 'Right Pants') +
          optionBtn('skinHat', 'Hat') +
          section('Skin File') +
          '<button class="mc-widget mc-btn" type="button" data-screen="skin" data-option-key="skin.choose" data-mc-action="choose-skin" data-tooltip="Load a 64x64 PNG skin">Choose Skin File...</button>' +
          '<button class="mc-widget mc-btn" type="button" data-screen="skin" data-option-key="skin.reset" data-mc-action="reset-skin" data-tooltip="Restore the default skin">Reset Skin</button>';
      }
    },
    language: {
      title: 'Language',
      footer: 'done',
      build: function () {
        var html = note('The interface language is stored with your other options.');
        for (var i = 0; i < ENUM.language.length; i++) {
          var id = ENUM.language[i];
          var selected = state.language === id;
          html += '<button class="mc-widget mc-btn mc-full' + (selected ? ' mc-selected' : '') + '" type="button" data-screen="language" data-option-key="language" data-value="' + esc(id) + '" data-mc-action="set-enum" aria-pressed="' + selected + '">' + esc(ENUM_LABELS.language[id]) + (selected ? ' \u2714' : '') + '</button>';
        }
        return html;
      }
    },
    packs: {
      title: 'Resource Packs',
      footer: 'done',
      build: function () {
        var html = note('Built-in packs. The Default pack is always enabled.');
        for (var i = 0; i < PACKS.length; i++) {
          var p = PACKS[i];
          var on = state.resourcePacks.indexOf(p.id) >= 0 || p.id === 'vanilla';
          html += '<button class="mc-widget mc-btn mc-full' + (on ? ' mc-selected' : '') + '" type="button" data-screen="packs" data-option-key="resourcePacks:' + esc(p.id) + '" data-pack="' + esc(p.id) + '" data-mc-action="toggle-pack" aria-pressed="' + on + '"' + (p.id === 'vanilla' ? ' disabled' : '') + '>' + esc(p.name) + ': <span class="mc-value">' + (on ? 'ON' : 'OFF') + '</span></button>';
        }
        return html;
      }
    }
  };

  function footerButton(action, label) {
    var key = action === 'done' ? 'done' : action === 'reset-keys' ? 'reset-keys' : 'reset-screen';
    return '<button class="mc-btn" type="button" data-screen="' + esc(screenId) + '" data-option-key="' + esc(key) + '" data-mc-action="' + esc(action) + '">' + esc(label) + '</button>';
  }

  function render() {
    var def = SCREENS[screenId] || SCREENS.main;
    titleEl.textContent = def.title;
    backBtn.hidden = stack.length <= 1;
    backBtn.dataset.screen = screenId;
    content.innerHTML = def.build();
    var fhtml = '';
    if (def.footer === 'controls') fhtml += footerButton('reset-keys', 'Reset All Keys');
    else if (def.footer === 'reset') fhtml += footerButton('reset-screen', 'Reset Options');
    fhtml += footerButton('done', 'Done');
    footer.innerHTML = fhtml;
    var buttons = footer.querySelectorAll('.mc-btn');
    if (buttons.length === 1) buttons[0].classList.add('mc-full-btn');
    applyUi();
    window.requestAnimationFrame(function () {
      if (!viewport) return;
      viewport.scrollTop = scrollMemo[screenId] || 0;
    });
  }

