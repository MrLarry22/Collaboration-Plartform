import { ServiceBusClient, ServiceBusReceiver, ServiceBusSender } from '@azure/service-bus';

export interface MessageEvent {
  type: string;
  data: any;
  timestamp: Date;
  userId?: string;
  roomId?: string;
}

export class AzureServiceBusService {
  private client: ServiceBusClient | null = null;
  private receivers: Map<string, ServiceBusReceiver> = new Map();
  private senders: Map<string, ServiceBusSender> = new Map();
  private connectionString: string;

  constructor() {
    this.connectionString = process.env.SERVICE_BUS_CONNECTION_STRING || '';
    
    if (!this.connectionString) {
      console.warn('Azure Service Bus connection string not provided. Running in local mode.');
    }
  }

  async initialize(): Promise<void> {
    if (!this.connectionString) {
      console.log('Azure Service Bus service initialized in local mode');
      return;
    }

    try {
      this.client = new ServiceBusClient(this.connectionString);
      
      // Initialize default queues/topics
      await this.setupQueues();
      
      console.log('Azure Service Bus service initialized successfully');
    } catch (error) {
      console.error('Failed to initialize Azure Service Bus service:', error);
      throw error;
    }
  }

  private async setupQueues(): Promise<void> {
    if (!this.client) return;

    try {
      // Setup message queue sender
      const messageSender = this.client.createSender('messages');
      this.senders.set('messages', messageSender);

      // Setup file events queue sender
      const fileSender = this.client.createSender('file-events');
      this.senders.set('file-events', fileSender);

      // Setup user activity queue sender
      const activitySender = this.client.createSender('user-activity');
      this.senders.set('user-activity', activitySender);

      console.log('Service Bus queues setup completed');
    } catch (error) {
      console.error('Error setting up Service Bus queues:', error);
    }
  }

  async sendMessage(queueName: string, message: MessageEvent): Promise<void> {
    try {
      if (!this.client) {
        console.log(`[Local Mode] Would send message to queue '${queueName}':`, message);
        return;
      }

      const sender = this.senders.get(queueName);
      if (!sender) {
        const newSender = this.client.createSender(queueName);
        this.senders.set(queueName, newSender);
      }

      const serviceBusMessage = {
        body: message,
        messageId: `${Date.now()}-${Math.random()}`,
        timeToLive: 60 * 60 * 1000, // 1 hour
        contentType: 'application/json'
      };

      await this.senders.get(queueName)!.sendMessages(serviceBusMessage);
      console.log(`Message sent to queue '${queueName}':`, message.type);
    } catch (error) {
      console.error(`Error sending message to queue '${queueName}':`, error);
    }
  }

  async subscribeToQueue(
    queueName: string, 
    handler: (message: MessageEvent) => Promise<void>
  ): Promise<void> {
    try {
      if (!this.client) {
        console.log(`[Local Mode] Would subscribe to queue '${queueName}'`);
        return;
      }

      const receiver = this.client.createReceiver(queueName);
      this.receivers.set(queueName, receiver);

      receiver.subscribe({
        processMessage: async (message) => {
          try {
            const messageEvent: MessageEvent = message.body;
            await handler(messageEvent);
            await receiver.completeMessage(message);
            console.log(`Message processed from queue '${queueName}':`, messageEvent.type);
          } catch (error) {
            console.error(`Error processing message from queue '${queueName}':`, error);
            await receiver.abandonMessage(message);
          }
        },
        processError: async (error) => {
          console.error(`Error receiving from queue '${queueName}':`, error);
        }
      });

      console.log(`Subscribed to queue '${queueName}'`);
    } catch (error) {
      console.error(`Error subscribing to queue '${queueName}':`, error);
    }
  }

  // Specific event methods
  async publishMessageEvent(roomId: string, userId: string, messageData: any): Promise<void> {
    const event: MessageEvent = {
      type: 'message.sent',
      data: messageData,
      timestamp: new Date(),
      userId,
      roomId
    };

    await this.sendMessage('messages', event);
  }

  async publishFileEvent(roomId: string, userId: string, fileData: any): Promise<void> {
    const event: MessageEvent = {
      type: 'file.uploaded',
      data: fileData,
      timestamp: new Date(),
      userId,
      roomId
    };

    await this.sendMessage('file-events', event);
  }

  async publishUserActivityEvent(userId: string, activity: string, data?: any): Promise<void> {
    const event: MessageEvent = {
      type: `user.${activity}`,
      data: data || {},
      timestamp: new Date(),
      userId
    };

    await this.sendMessage('user-activity', event);
  }

  // Subscribe to events
  async subscribeToMessageEvents(handler: (event: MessageEvent) => Promise<void>): Promise<void> {
    await this.subscribeToQueue('messages', handler);
  }

  async subscribeToFileEvents(handler: (event: MessageEvent) => Promise<void>): Promise<void> {
    await this.subscribeToQueue('file-events', handler);
  }

  async subscribeToUserActivityEvents(handler: (event: MessageEvent) => Promise<void>): Promise<void> {
    await this.subscribeToQueue('user-activity', handler);
  }

  async close(): Promise<void> {
    try {
      // Close all receivers
      for (const [queueName, receiver] of this.receivers) {
        await receiver.close();
        console.log(`Receiver for queue '${queueName}' closed`);
      }
      this.receivers.clear();

      // Close all senders
      for (const [queueName, sender] of this.senders) {
        await sender.close();
        console.log(`Sender for queue '${queueName}' closed`);
      }
      this.senders.clear();

      // Close the client
      if (this.client) {
        await this.client.close();
        this.client = null;
        console.log('Azure Service Bus client closed');
      }
    } catch (error) {
      console.error('Error closing Azure Service Bus service:', error);
    }
  }
}
