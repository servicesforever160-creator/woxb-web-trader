export type Notification = {
    id: string;
    title: string;
    description: string;
    is_read: boolean;
    read_at?: string | null;
    created_at: string;
};

export type NotificationsResponse = {
    status: boolean;
    message?: string;
    data?: {
        notifications: Notification[];
        pagination: {
            page: number;
            limit: number;
            total: number;
            totalPages: number;
        };
    };
};

export type UnreadCountResponse = {
    status: boolean;
    message?: string;
    data?: {
        count: number;
    };
};