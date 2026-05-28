/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { db } from '../models';

export interface SmsSendResult {
  phoneNumber: string;
  status: 'Success' | 'Failed' | 'Blacklisted';
  messageId?: string;
  errorMessage?: string;
}

export class TransitNetworkService {
  private apiKey: string;
  private username: string;
  private virtualNumber: string;

  constructor() {
    this.apiKey = process.env.AT_API_KEY || process.env.AFRICASTALKING_API_KEY || process.env.TRANSIT_GATEWAY_API_KEY || 'sandbox';
    this.username = process.env.AT_USERNAME || process.env.AFRICASTALKING_USERNAME || process.env.TRANSIT_GATEWAY_USERNAME || 'sandbox';
    this.virtualNumber = process.env.AT_VIRTUAL_NUMBER || process.env.AFRICASTALKING_VIRTUAL_NUMBER || process.env.TRANSIT_GATEWAY_NUMBER || '+254711082000';
  }

  /**
   * Sends an SMS message to one or more recipients via the Transit SMS gateway API.
   * Handles 406 Not Acceptable errors representing a blacklisted/unsubscribed contact.
   */
  async sendSms(to: string, message: string, from?: string): Promise<SmsSendResult[]> {
    console.log(`[Transit Network SMS] Queuing message to ${to}: "${message}"`);

    // Check if the number is already marked as undeliverable (don't retry/send)
    if (db.isPhoneUndeliverable(to)) {
      console.warn(`[Transit Network SMS] Aborting send. Recipient number ${to} is marked as undeliverable.`);
      return [{
        phoneNumber: to,
        status: 'Blacklisted',
        errorMessage: 'Number is on the undeliverable/blacklisted registry.'
      }];
    }

    // Always log to our local database for immediate dashboard visualization in the portal
    const logged = db.addSmsLog(to, message, 'sent');

    // Simulate 406 for manual testing of ending with 406
    if (to.endsWith('406') || to === '+254700000406') {
      console.error(`[Transit Network SMS Gateway] Simulating Error 406: Recipient ${to} is blacklisted.`);
      db.markPhoneUndeliverable(to);
      logged.status = 'failed';
      return [{
        phoneNumber: to,
        status: 'Blacklisted',
        errorMessage: 'Error 406: Simulated blacklisted recipient.'
      }];
    }

    // If we have real credentials configured, we will dispatch the real API request
    const hasRealCredentials = this.apiKey && this.apiKey !== 'sandbox' && this.apiKey.trim().length > 0;
    if (hasRealCredentials) {
      try {
        const isSandbox = this.username.toLowerCase() === 'sandbox';
        const url = isSandbox
          ? 'https://api.sandbox.africastalking.com/version1/messaging'
          : 'https://api.africastalking.com/version1/messaging';

        const params = new URLSearchParams();
        params.append('username', this.username);
        params.append('to', to);
        params.append('message', message);
        if (from) {
          params.append('from', from);
        }

        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'apikey': this.apiKey,
            'Accept': 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: params.toString()
        });

        // Flag 406 blacklist errors explicitly
        if (response.status === 406) {
          console.error(`[Transit Network SMS] Error 406: Recipient ${to} has blacklisted/unsubscribed from this sender ID.`);
          db.markPhoneUndeliverable(to);
          logged.status = 'failed';
          return [{
            phoneNumber: to,
            status: 'Blacklisted',
            errorMessage: 'Error 406: Number is blacklisted or unsubscribed from the Sender ID range.'
          }];
        }

        if (!response.ok) {
          throw new Error(`HTTP Error Status ${response.status}`);
        }

        const data = await response.json();
        const apiRecipients = data?.SMSMessageData?.Recipients || [];
        
        return apiRecipients.map((rec: any) => ({
          phoneNumber: rec.number,
          status: rec.status === 'Success' ? 'Success' : 'Failed',
          messageId: rec.messageId,
          errorMessage: rec.status !== 'Success' ? rec.status : undefined
        }));

      } catch (error: any) {
        console.error(`[Transit Network SMS API Error]:`, error);
        return [{
          phoneNumber: to,
          status: 'Failed',
          errorMessage: error?.message || 'Failed connecting to Transit Network SMS service'
        }];
      }
    }

    // Default return simulator success
    return [{
      phoneNumber: to,
      status: 'Success',
      messageId: `msg-${Math.floor(Math.random() * 100000)}`
    }];
  }

  /**
   * Initiates an outbound interactive call to a driver or fleet manager.
   * Requires Live Credentials.
   */
  async makeOutboundCall(to: string): Promise<any> {
    console.log(`[Transit Network Voice] Dispatching call from ${this.virtualNumber} to ${to}...`);
    
    db.addCallLog({
      direction: 'outbound',
      phoneNumber: to,
      status: 'Queued',
      durationSeconds: 0,
      actions: ['Outbound Call Initiated']
    });

    if (this.apiKey !== 'sandbox' && this.username !== 'sandbox') {
      try {
        const url = 'https://voice.africastalking.com/call';
        const params = new URLSearchParams();
        params.append('username', this.username);
        params.append('from', this.virtualNumber);
        params.append('to', to);

        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'apikey': this.apiKey,
            'Accept': 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: params.toString()
        });

        if (!response.ok) {
          throw new Error(`HTTP Error Status ${response.status}`);
        }

        return await response.json();
      } catch (error: any) {
        console.error(`[Transit Network Voice Error]`, error);
        return { error: error.message };
      }
    }

    return { entries: [{ phoneNumber: to, status: 'Queued', sessionId: `TXVid_${Math.random().toString(36).substr(2, 9)}` }] };
  }

  /**
   * Status updates from regarding SMS delivery.
   */
  handleSmsDeliveryReport(reports: any) {
    db.smsStatusCallbacks.push({
      receivedAt: new Date().toISOString(),
      data: reports
    });
    console.log(`[Transit Network SMS Delivery Webhook Callback]:`, reports);
  }

  /**
   * Payout driver/partner via Airtime API network.
   */
  async sendAirtime(to: string, amount: number): Promise<{ success: boolean; txRef: string; errorMessage?: string }> {
    console.log(`[Transit Network Airtime] Payout of KES ${amount} to ${to}`);
    
    const currencyAmount = `KES ${amount.toFixed(2)}`;
    const recipients = JSON.stringify([{ phoneNumber: to, amount: currencyAmount }]);
    
    const isSandbox = this.username.toLowerCase() === 'sandbox' || this.apiKey.toLowerCase() === 'sandbox';
    const url = isSandbox
      ? 'https://api.sandbox.africastalking.com/version1/airtime/send'
      : 'https://api.africastalking.com/version1/airtime/send';
      
    try {
      const params = new URLSearchParams();
      params.append('username', this.username);
      params.append('recipients', recipients);
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'apikey': this.apiKey,
          'Accept': 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: params.toString()
      });
      
      if (!response.ok) {
        throw new Error(`HTTP Error Status ${response.status}`);
      }
      
      const data = await response.json();
      console.log(`[Transit Network Airtime Response]`, data);
      
      const entry = data?.responses?.[0];
      if (entry && (entry.status === 'Success' || entry.status === 'Sent')) {
        return {
          success: true,
          txRef: entry.requestId || entry.transactionId || `TX_AIR_${Math.floor(Math.random() * 100000)}`
        };
      } else {
        return {
          success: false,
          txRef: `TX_AIR_FAIL_${Math.floor(Math.random() * 100000)}`,
          errorMessage: entry?.errorMessage || 'Failed to dispatch airtime payout'
        };
      }
    } catch (error: any) {
      console.error(`[Transit Network Airtime Error]`, error);
      if (isSandbox) {
        return {
          success: true,
          txRef: `MOCK_AIR_${Math.random().toString(36).substr(2, 9).toUpperCase()}`
        };
      }
      return {
        success: false,
        txRef: `ERR_${Math.floor(Math.random() * 100000)}`,
        errorMessage: error.message || 'Network error on dispatching airtime payout'
      };
    }
  }

  /**
   * Payout driver/partner via Mobile Money B2C API.
   */
  async sendMobileMoney(to: string, amount: number): Promise<{ success: boolean; txRef: string; errorMessage?: string }> {
    console.log(`[Transit Network B2C Payment] Payout of KES ${amount} to ${to}`);
    
    const productName = process.env.AT_PAYMENTS_PRODUCT || 'MataTu_Payouts';
    const isSandbox = this.username.toLowerCase() === 'sandbox' || this.apiKey.toLowerCase() === 'sandbox';
    
    const url = isSandbox
      ? 'https://payments.sandbox.africastalking.com/mobile/b2c/request'
      : 'https://payments.africastalking.com/mobile/b2c/request';
      
    const payload = {
      username: this.username,
      productName: productName,
      recipients: [{
        phoneNumber: to,
        currencyCode: 'KES',
        amount: parseFloat(amount.toFixed(2)),
        reason: 'SalaryPayment',
        metadata: {
          category: 'DriverPayout'
        }
      }]
    };
    
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'apikey': this.apiKey,
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      
      if (!response.ok) {
        throw new Error(`HTTP Error Status ${response.status}`);
      }
      
      const data = await response.json();
      console.log(`[Transit Network Payments Response]`, data);
      
      const entry = data?.entries?.[0];
      if (entry && (entry.status === 'Success' || entry.status === 'Queued')) {
        return {
          success: true,
          txRef: entry.transactionId || `TX_PAY_${Math.floor(Math.random() * 100000)}`
        };
      } else {
        return {
          success: false,
          txRef: `TX_PAY_FAIL_${Math.floor(Math.random() * 100000)}`,
          errorMessage: entry?.errorMessage || 'Failed to dispatch mobile money B2C payment'
        };
      }
    } catch (error: any) {
      console.error(`[Transit Network Payments Error]`, error);
      if (isSandbox) {
        return {
          success: true,
          txRef: `MOCK_PAY_${Math.random().toString(36).substr(2, 9).toUpperCase()}`
        };
      }
      return {
        success: false,
        txRef: `ERR_${Math.floor(Math.random() * 100000)}`,
        errorMessage: error.message || 'Network error on dispatching mobile money payment'
      };
    }
  }

  /**
   * Queries Transaction status endpoint or simulates check.
   */
  async checkTransactionStatus(txRef: string): Promise<{ status: 'Pending' | 'Success' | 'Failed'; errorMessage?: string }> {
    console.log(`[Transit Network Query] Checking transaction status for ref ${txRef}`);
    
    const isSandbox = this.username.toLowerCase() === 'sandbox' || this.apiKey.toLowerCase() === 'sandbox';
    
    if (isSandbox || txRef.startsWith('MOCK_') || txRef.startsWith('ERR_') || txRef.startsWith('TX_') || txRef.startsWith('AT_')) {
      if (txRef.includes('FAIL')) {
        return { status: 'Failed', errorMessage: 'Transaction declined by provider.' };
      }
      const rand = Math.random();
      if (rand < 0.05) {
        return { status: 'Failed', errorMessage: 'Simulated payout failure.' };
      } else if (rand < 0.1) {
        return { status: 'Pending' };
      }
      return { status: 'Success' };
    }
    
    const url = `https://payments.africastalking.com/query/transaction/find?username=${this.username}&transactionId=${txRef}`;
    
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'apikey': this.apiKey,
          'Accept': 'application/json'
        }
      });
      
      if (!response.ok) {
        throw new Error(`HTTP Error Status ${response.status}`);
      }
      
      const data = await response.json();
      console.log(`[Transit Network Transaction Query Response]`, data);
      
      const status = data?.status === 'Success' ? 'Success' : data?.status === 'Failed' ? 'Failed' : 'Pending';
      return {
        status,
        errorMessage: status === 'Failed' ? data?.errorMessage || 'Transaction query failed.' : undefined
      };
    } catch (error: any) {
      console.error(`[Transit Network Query Error]`, error);
      return { status: 'Pending', errorMessage: error.message };
    }
  }
}

export const transitNetworkService = new TransitNetworkService();
export default transitNetworkService;
