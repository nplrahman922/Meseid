import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JidPhoneResolver } from '../../src/whatsapp/resolvers/jid-phone.resolver';

describe('WhatsApp Group Outbound JID Resolution (TC-OPB-13)', () => {
  it('langsung mempertahankan JID grup @g.us tanpa lookup LID', async () => {
    let lidLookupCalled = false;
    const fakeSock: any = {
      signalRepository: {
        lidMapping: {
          getPNForLID: async () => {
            lidLookupCalled = true;
            return '628111111@s.whatsapp.net';
          },
        },
      },
      groupMetadata: async () => {
        lidLookupCalled = true;
        return { participants: [] };
      },
    };

    const resolved = await JidPhoneResolver.resolveOutboundRecipient(
      fakeSock,
      ' 12036399999999@g.us '
    );
    assert.equal(resolved, '12036399999999@g.us');
    assert.equal(lidLookupCalled, false);
  });
});
